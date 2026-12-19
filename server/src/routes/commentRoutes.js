import express from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { asyncHandler, AppError, sendSuccess } from '../utils/errors.js';
import { validateBody } from '../middleware/validate.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { recordPostEvent, buildSessionHash } from '../services/analyticsService.js';
import { moderateCommentWithGraph } from '../agents/moderationGraph.js';

const router = express.Router();

const commentSchema = z.object({
  body: z.string().min(2).max(1500),
  parent_id: z.string().uuid().nullable().optional(),
});

router.get(
  '/post/:postId',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT c.id, c.post_id, c.user_id, c.parent_id, c.body, c.moderation_status, c.created_at,
              u.name AS author_name, u.username AS author_username, u.avatar_url AS author_avatar
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.post_id = $1 AND c.moderation_status = 'approved'
       ORDER BY c.created_at ASC`,
      [req.params.postId]
    );
    sendSuccess(res, { comments: rows });
  })
);

router.post(
  '/post/:postId',
  requireAuth,
  validateBody(commentSchema),
  asyncHandler(async (req, res) => {
    const { postId } = req.params;
    const { body, parent_id } = req.body;

    const { rows: [post] } = await query(`SELECT id FROM posts WHERE id = $1`, [postId]);
    if (!post) throw new AppError('Post not found', 404, 'NOT_FOUND');

    // Run LangGraph moderation agent (falls back gracefully to 'approved' if no Gemini key)
    const modResult = await moderateCommentWithGraph(body);
    if (modResult.status === 'rejected') {
      throw new AppError(
        `Comment blocked by moderation: ${modResult.reason || 'Violates community guidelines'}`,
        400,
        'COMMENT_REJECTED'
      );
    }

    const { rows: [comment] } = await query(
      `INSERT INTO comments (post_id, user_id, parent_id, body, moderation_status, moderation_reason)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [postId, req.user.id, parent_id || null, body.trim(), modResult.status, modResult.reason || '']
    );

    if (modResult.status === 'approved') {
      await query(`UPDATE posts SET comments_count = comments_count + 1 WHERE id = $1`, [postId]);
      recordPostEvent({
        postId,
        userId: req.user.id,
        sessionHash: buildSessionHash(req),
        eventType: 'comment',
      }).catch(() => {});
    }

    sendSuccess(
      res,
      {
        comment: {
          ...comment,
          author_name: req.user.name,
          author_username: req.user.username,
          author_avatar: req.user.avatar_url,
        },
      },
      modResult.status === 'pending' ? 'Comment submitted for review' : 'Comment posted',
      201
    );
  })
);

router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows: [existing] } = await query(`SELECT * FROM comments WHERE id = $1`, [req.params.id]);
    if (!existing) throw new AppError('Comment not found', 404, 'NOT_FOUND');
    if (existing.user_id !== req.user.id && req.user.role !== 'admin') {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }
    await query(`DELETE FROM comments WHERE id = $1`, [req.params.id]);
    if (existing.moderation_status === 'approved') {
      await query(
        `UPDATE posts SET comments_count = GREATEST(0, comments_count - 1) WHERE id = $1`,
        [existing.post_id]
      );
    }
    sendSuccess(res, null, 'Comment deleted');
  })
);

export default router;
