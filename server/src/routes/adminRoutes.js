import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { asyncHandler, AppError, sendSuccess } from '../utils/errors.js';
import { requireAdmin } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';

const router = express.Router();
router.use(requireAdmin);

router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const { rows: [counts] } = await query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS total_users,
        (SELECT COUNT(*)::int FROM subscriptions WHERE plan_id <> 'free' AND status IN ('active', 'trialing')) AS pro_subscribers,
        (SELECT COUNT(*)::int FROM posts WHERE status = 'published') AS published_posts,
        (SELECT COUNT(*)::int FROM posts WHERE status = 'draft') AS draft_posts,
        (SELECT COUNT(*)::int FROM comments WHERE moderation_status = 'pending') AS pending_comments,
        (SELECT COALESCE(SUM(views_count), 0)::int FROM posts) AS total_views,
        (SELECT COALESCE(SUM(credits_cost), 0)::int FROM ai_usage_logs WHERE created_at >= date_trunc('month', NOW())) AS ai_credits_this_month,
        (SELECT COALESCE(SUM(amount), 0)::int FROM payments WHERE status = 'succeeded' AND currency = 'USD') AS revenue_usd_cents,
        (SELECT COALESCE(SUM(amount), 0)::int FROM payments WHERE status = 'succeeded' AND currency = 'INR') AS revenue_inr_paise
    `);

    const { rows: trend } = await query(`
      WITH dates AS (
        SELECT generate_series(CURRENT_DATE - 13, CURRENT_DATE, '1 day'::interval)::date AS d
      )
      SELECT
        to_char(dates.d, 'YYYY-MM-DD') AS date,
        COALESCE((SELECT COUNT(*)::int FROM users u WHERE u.created_at::date = dates.d), 0) AS new_users,
        COALESCE((SELECT SUM(s.views)::int FROM post_daily_stats s WHERE s.stat_date = dates.d), 0) AS views
      FROM dates
      ORDER BY dates.d ASC
    `);

    sendSuccess(res, { counts, trend });
  })
);

router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const q = (req.query.q || '').trim();
    const params = [];
    let where = '';
    if (q) {
      params.push(`%${q}%`);
      where = `WHERE u.name ILIKE $1 OR u.email ILIKE $1 OR u.username ILIKE $1`;
    }

    const { rows } = await query(
      `SELECT u.id, u.name, u.username, u.email, u.role, u.created_at,
              COALESCE(s.plan_id, 'free') AS plan_id,
              COALESCE(s.status, 'active') AS subscription_status,
              (SELECT COUNT(*)::int FROM posts p WHERE p.author_id = u.id) AS posts_count,
              COALESCE((
                SELECT SUM(a.credits_cost)::int FROM ai_usage_logs a
                WHERE a.user_id = u.id AND a.created_at >= date_trunc('month', NOW())
              ), 0) AS ai_credits_used
       FROM users u
       LEFT JOIN subscriptions s ON s.user_id = u.id
       ${where}
       ORDER BY u.created_at DESC
       LIMIT 100`,
      params
    );

    sendSuccess(res, { users: rows });
  })
);

const updateUserSchema = z.object({
  role: z.enum(['user', 'admin']).optional(),
  plan_id: z.enum(['free', 'pro_monthly', 'pro_yearly']).optional(),
  new_password: z.string().min(6).max(100).optional(),
});

router.patch(
  '/users/:id',
  validateBody(updateUserSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { role, plan_id, new_password } = req.body;

    const { rows: [target] } = await query(`SELECT id FROM users WHERE id = $1`, [id]);
    if (!target) throw new AppError('User not found', 404, 'NOT_FOUND');

    if (id === req.user.id && role === 'user') {
      throw new AppError('You cannot remove your own admin role', 400, 'BAD_REQUEST');
    }

    if (role) {
      await query(`UPDATE users SET role = $1, updated_at = NOW() WHERE id = $2`, [role, id]);
    }
    if (new_password) {
      const hash = await bcrypt.hash(new_password, 10);
      await query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [hash, id]);
    }
    if (plan_id) {
      await query(
        `INSERT INTO subscriptions (user_id, plan_id, gateway, status)
         VALUES ($1, $2, 'admin_override', 'active')
         ON CONFLICT (user_id) DO UPDATE SET
           plan_id = EXCLUDED.plan_id,
           status = 'active',
           updated_at = NOW()`,
        [id, plan_id]
      );
    }

    sendSuccess(res, { updated: true }, 'User updated by admin');
  })
);

router.get(
  '/posts',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(
      `SELECT p.id, p.title, p.slug, p.status, p.is_premium, p.views_count, p.likes_count,
              p.comments_count, p.published_at, p.created_at,
              u.name AS author_name, u.username AS author_username, u.email AS author_email
       FROM posts p
       JOIN users u ON u.id = p.author_id
       ORDER BY p.created_at DESC
       LIMIT 100`
    );
    sendSuccess(res, { posts: rows });
  })
);

router.patch(
  '/posts/:id',
  validateBody(
    z.object({
      status: z.enum(['draft', 'published', 'archived']).optional(),
      is_premium: z.boolean().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { status, is_premium } = req.body;
    const { rows: [updated] } = await query(
      `UPDATE posts SET
         status = COALESCE($1, status),
         is_premium = COALESCE($2, is_premium),
         updated_at = NOW()
       WHERE id = $3
       RETURNING id, status, is_premium`,
      [status ?? null, is_premium ?? null, req.params.id]
    );
    if (!updated) throw new AppError('Post not found', 404, 'NOT_FOUND');
    sendSuccess(res, { post: updated }, 'Post updated');
  })
);

router.delete(
  '/posts/:id',
  asyncHandler(async (req, res) => {
    const { rowCount } = await query(`DELETE FROM posts WHERE id = $1`, [req.params.id]);
    if (!rowCount) throw new AppError('Post not found', 404, 'NOT_FOUND');
    sendSuccess(res, null, 'Post removed');
  })
);

router.get(
  '/comments',
  asyncHandler(async (req, res) => {
    const status = req.query.status || '';
    const params = [];
    let where = '';
    if (status && ['approved', 'pending', 'rejected'].includes(status)) {
      params.push(status);
      where = `WHERE c.moderation_status = $1`;
    }

    const { rows } = await query(
      `SELECT c.id, c.body, c.moderation_status, c.moderation_reason, c.created_at,
              u.name AS author_name, u.email AS author_email,
              p.title AS post_title, p.slug AS post_slug, p.id AS post_id
       FROM comments c
       JOIN users u ON u.id = c.user_id
       JOIN posts p ON p.id = c.post_id
       ${where}
       ORDER BY c.created_at DESC
       LIMIT 100`,
      params
    );
    sendSuccess(res, { comments: rows });
  })
);

router.patch(
  '/comments/:id',
  validateBody(z.object({ moderation_status: z.enum(['approved', 'pending', 'rejected']) })),
  asyncHandler(async (req, res) => {
    const { rows: [existing] } = await query(`SELECT id, post_id, moderation_status FROM comments WHERE id = $1`, [
      req.params.id,
    ]);
    if (!existing) throw new AppError('Comment not found', 404, 'NOT_FOUND');

    const nextStatus = req.body.moderation_status;
    await query(`UPDATE comments SET moderation_status = $1, updated_at = NOW() WHERE id = $2`, [
      nextStatus,
      existing.id,
    ]);

    if (existing.moderation_status !== 'approved' && nextStatus === 'approved') {
      await query(`UPDATE posts SET comments_count = comments_count + 1 WHERE id = $1`, [existing.post_id]);
    } else if (existing.moderation_status === 'approved' && nextStatus !== 'approved') {
      await query(`UPDATE posts SET comments_count = GREATEST(0, comments_count - 1) WHERE id = $1`, [
        existing.post_id,
      ]);
    }

    sendSuccess(res, { moderation_status: nextStatus }, 'Comment moderation updated');
  })
);

router.get(
  '/payments',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(
      `SELECT pay.id, pay.plan_id, pay.gateway, pay.gateway_payment_id, pay.amount, pay.currency, pay.status, pay.created_at,
              u.name AS user_name, u.email AS user_email
       FROM payments pay
       JOIN users u ON u.id = pay.user_id
       ORDER BY pay.created_at DESC
       LIMIT 100`
    );
    sendSuccess(res, { payments: rows });
  })
);

export default router;
