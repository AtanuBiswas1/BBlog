import express from 'express';
import multer from 'multer';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, AppError, sendSuccess } from '../utils/errors.js';
import { validateBody } from '../middleware/validate.js';
import { optionalAuth, requireAuth } from '../middleware/authMiddleware.js';
import { saveUploadedBuffer, deleteStoredFile } from '../services/storageService.js';
import { buildSessionHash, recordPostEvent } from '../services/analyticsService.js';
import { estimateReadingTime, extractPreviewHtml, slugify, stripHtml } from '../utils/text.js';
import { indexPostEmbeddings, updateUserInterestVector } from '../services/embeddingService.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });

const postSchema = z.object({
  title: z.string().min(3).max(250),
  slug: z.string().min(2).max(280).optional(),
  excerpt: z.string().max(500).optional(),
  content: z.string().min(10),
  featured_image_url: z.string().max(600).optional(),
  status: z.enum(['draft', 'published', 'archived']).default('published'),
  is_premium: z.boolean().default(false),
  tags: z.array(z.string().max(40)).max(8).optional(),
});

async function syncPostTags(client, postId, tags = []) {
  await client.query(`DELETE FROM post_tags WHERE post_id = $1`, [postId]);
  const cleanTags = [...new Set(tags.map((t) => t.trim()).filter(Boolean))].slice(0, 8);
  for (const name of cleanTags) {
    const tagSlug = slugify(name);
    if (!tagSlug) continue;
    const { rows: [tag] } = await client.query(
      `INSERT INTO tags (name, slug) VALUES ($1, $2)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [name, tagSlug]
    );
    await client.query(
      `INSERT INTO post_tags (post_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [postId, tag.id]
    );
  }
}

router.post(
  '/upload',
  requireAuth,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('No file provided', 400, 'FILE_REQUIRED');
    const saved = await saveUploadedBuffer(req.file.buffer, {
      filename: req.file.originalname,
      mimeType: req.file.mimetype,
    });
    sendSuccess(res, saved, 'File uploaded', 201);
  })
);

router.get(
  '/tags',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(
      `SELECT t.id, t.name, t.slug, COUNT(pt.post_id)::int AS posts_count
       FROM tags t
       LEFT JOIN post_tags pt ON pt.tag_id = t.id
       GROUP BY t.id
       ORDER BY posts_count DESC, t.name ASC
       LIMIT 30`
    );
    sendSuccess(res, { tags: rows });
  })
);

router.get(
  '/mine',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image_url, p.status, p.is_premium,
              p.reading_time_mins, p.views_count, p.likes_count, p.comments_count, p.bookmarks_count,
              p.published_at, p.created_at, p.updated_at,
              COALESCE(ARRAY_AGG(t.name) FILTER (WHERE t.name IS NOT NULL), '{}') AS tags
       FROM posts p
       LEFT JOIN post_tags pt ON pt.post_id = p.id
       LEFT JOIN tags t ON t.id = pt.tag_id
       WHERE p.author_id = $1
       GROUP BY p.id
       ORDER BY p.updated_at DESC`,
      [req.user.id]
    );
    sendSuccess(res, { posts: rows });
  })
);

router.get(
  '/bookmarks',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image_url, p.is_premium,
              p.reading_time_mins, p.views_count, p.likes_count, p.comments_count, p.published_at,
              u.name AS author_name, u.username AS author_username, u.avatar_url AS author_avatar,
              COALESCE(ARRAY_AGG(t.name) FILTER (WHERE t.name IS NOT NULL), '{}') AS tags
       FROM post_bookmarks pb
       JOIN posts p ON p.id = pb.post_id
       JOIN users u ON u.id = p.author_id
       LEFT JOIN post_tags pt ON pt.post_id = p.id
       LEFT JOIN tags t ON t.id = pt.tag_id
       WHERE pb.user_id = $1 AND p.status = 'published'
       GROUP BY p.id, u.id, pb.created_at
       ORDER BY pb.created_at DESC`,
      [req.user.id]
    );
    sendSuccess(res, { posts: rows });
  })
);

router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 12));
    const offset = (page - 1) * limit;
    const tag = req.query.tag?.trim();
    const search = req.query.q?.trim();
    const sort = req.query.sort || 'latest'; // 'latest' | 'trending'

    const conditions = [`p.status = 'published'`];
    const params = [];
    let idx = 1;

    if (tag) {
      conditions.push(`EXISTS (
        SELECT 1 FROM post_tags pt2 JOIN tags t2 ON t2.id = pt2.tag_id
        WHERE pt2.post_id = p.id AND (t2.slug = $${idx} OR LOWER(t2.name) = LOWER($${idx}))
      )`);
      params.push(tag);
      idx++;
    }

    if (search) {
      conditions.push(
        `(p.search_vector @@ plainto_tsquery('english', $${idx}) OR p.title ILIKE '%' || $${idx} || '%')`
      );
      params.push(search);
      idx++;
    }

    const orderBy =
      sort === 'trending'
        ? `((p.views_count + p.likes_count * 3 + p.comments_count * 5 + p.bookmarks_count * 4)::float / POWER(GREATEST(EXTRACT(EPOCH FROM (NOW() - COALESCE(p.published_at, p.created_at))) / 3600, 1) + 2, 1.5)) DESC`
        : `p.published_at DESC NULLS LAST, p.created_at DESC`;

    const whereClause = conditions.join(' AND ');

    const { rows: posts } = await query(
      `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image_url, p.is_premium,
              p.reading_time_mins, p.views_count, p.likes_count, p.comments_count, p.bookmarks_count,
              p.published_at, p.created_at,
              u.id AS author_id, u.name AS author_name, u.username AS author_username, u.avatar_url AS author_avatar,
              COALESCE(ARRAY_AGG(t.name) FILTER (WHERE t.name IS NOT NULL), '{}') AS tags
       FROM posts p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN post_tags pt ON pt.post_id = p.id
       LEFT JOIN tags t ON t.id = pt.tag_id
       WHERE ${whereClause}
       GROUP BY p.id, u.id
       ORDER BY ${orderBy}
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, limit, offset]
    );

    const { rows: [countRow] } = await query(
      `SELECT COUNT(*)::int AS total FROM posts p WHERE ${whereClause}`,
      params
    );

    sendSuccess(res, {
      posts,
      pagination: {
        page,
        limit,
        total: countRow.total,
        totalPages: Math.ceil(countRow.total / limit),
      },
    });
  })
);

router.get(
  '/:slugOrId',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { slugOrId } = req.params;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId);

    const { rows } = await query(
      `SELECT p.*, u.name AS author_name, u.username AS author_username, u.avatar_url AS author_avatar, u.bio AS author_bio,
              COALESCE(ARRAY_AGG(t.name) FILTER (WHERE t.name IS NOT NULL), '{}') AS tags
       FROM posts p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN post_tags pt ON pt.post_id = p.id
       LEFT JOIN tags t ON t.id = pt.tag_id
       WHERE ${isUuid ? 'p.id = $1' : 'p.slug = $1'}
       GROUP BY p.id, u.id`,
      [slugOrId]
    );

    const post = rows[0];
    if (!post) throw new AppError('Post not found', 404, 'NOT_FOUND');

    const isAuthor = req.user?.id === post.author_id;
    if (post.status !== 'published' && !isAuthor) {
      throw new AppError('Post not found', 404, 'NOT_FOUND');
    }

    const isProUser =
      req.user &&
      req.user.plan_id !== 'free' &&
      ['active', 'trialing'].includes(req.user.subscription_status);

    const isLocked = post.is_premium && !isAuthor && !isProUser;

    // Record view event asynchronously
    if (post.status === 'published') {
      const sessionHash = buildSessionHash(req);
      const referrer = req.query.ref || req.headers.referer || 'direct';
      recordPostEvent({
        postId: post.id,
        userId: req.user?.id || null,
        sessionHash,
        eventType: 'view',
        referrer: String(referrer).slice(0, 120),
      }).catch(() => {});
    }

    let liked = false;
    let bookmarked = false;
    if (req.user) {
      const [likeRes, bmRes] = await Promise.all([
        query(`SELECT 1 FROM post_likes WHERE user_id = $1 AND post_id = $2`, [req.user.id, post.id]),
        query(`SELECT 1 FROM post_bookmarks WHERE user_id = $1 AND post_id = $2`, [req.user.id, post.id]),
      ]);
      liked = likeRes.rows.length > 0;
      bookmarked = bmRes.rows.length > 0;
    }

    sendSuccess(res, {
      post: {
        ...post,
        content: isLocked ? extractPreviewHtml(post.content) : post.content,
        is_locked: isLocked,
        liked_by_me: liked,
        bookmarked_by_me: bookmarked,
      },
    });
  })
);

router.post(
  '/',
  requireAuth,
  validateBody(postSchema),
  asyncHandler(async (req, res) => {
    const { title, slug, excerpt, content, featured_image_url, status, is_premium, tags } = req.body;
    const baseSlug = slugify(slug || title) || `post-${Date.now()}`;
    const { rows: slugCheck } = await query(`SELECT 1 FROM posts WHERE slug = $1`, [baseSlug]);
    const finalSlug = slugCheck.length > 0 ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const cleanExcerpt = excerpt?.trim() || stripHtml(content).slice(0, 180);
    const readingTime = estimateReadingTime(content);

    const created = await withTransaction(async (client) => {
      const { rows: [post] } = await client.query(
        `INSERT INTO posts (
           author_id, title, slug, excerpt, content, featured_image_url,
           status, is_premium, reading_time_mins, published_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CASE WHEN $7 = 'published' THEN NOW() ELSE NULL END)
         RETURNING *`,
        [
          req.user.id,
          title.trim(),
          finalSlug,
          cleanExcerpt,
          content,
          featured_image_url || '',
          status,
          is_premium,
          readingTime,
        ]
      );
      if (tags) await syncPostTags(client, post.id, tags);
      return post;
    });

    if (created.status === 'published') {
      try {
        await indexPostEmbeddings(created);
      } catch (e) {
        console.error('Embedding error:', e.message);
      }
    }

    sendSuccess(res, { post: created }, 'Post created', 201);
  })
);

router.put(
  '/:id',
  requireAuth,
  validateBody(postSchema.partial()),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { rows: [existing] } = await query(`SELECT * FROM posts WHERE id = $1`, [id]);
    if (!existing) throw new AppError('Post not found', 404, 'NOT_FOUND');
    if (existing.author_id !== req.user.id && req.user.role !== 'admin') {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }

    const { title, slug, excerpt, content, featured_image_url, status, is_premium, tags } = req.body;
    const nextContent = content ?? existing.content;
    const nextReadingTime = content ? estimateReadingTime(nextContent) : existing.reading_time_mins;
    const nextExcerpt = excerpt ?? (content ? stripHtml(nextContent).slice(0, 180) : existing.excerpt);

    let nextSlug = existing.slug;
    if (slug && slugify(slug) !== existing.slug) {
      const candidate = slugify(slug);
      const { rows: clash } = await query(`SELECT 1 FROM posts WHERE slug = $1 AND id <> $2`, [candidate, id]);
      nextSlug = clash.length > 0 ? `${candidate}-${Date.now().toString().slice(-4)}` : candidate;
    }

    const updated = await withTransaction(async (client) => {
      const { rows: [post] } = await client.query(
        `UPDATE posts SET
           title = COALESCE($1, title),
           slug = $2,
           excerpt = $3,
           content = $4,
           featured_image_url = COALESCE($5, featured_image_url),
           status = COALESCE($6, status),
           is_premium = COALESCE($7, is_premium),
           reading_time_mins = $8,
           published_at = CASE WHEN COALESCE($6, status) = 'published' AND published_at IS NULL THEN NOW() ELSE published_at END,
           updated_at = NOW()
         WHERE id = $9
         RETURNING *`,
        [
          title ?? null,
          nextSlug,
          nextExcerpt,
          nextContent,
          featured_image_url ?? null,
          status ?? null,
          is_premium ?? null,
          nextReadingTime,
          id,
        ]
      );
      if (tags) await syncPostTags(client, post.id, tags);
      return post;
    });

    if (updated.status === 'published') {
      try {
        await indexPostEmbeddings(updated);
      } catch (e) {
        console.error('Embedding error:', e.message);
      }
    }

    sendSuccess(res, { post: updated }, 'Post updated');
  })
);

router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { rows: [existing] } = await query(`SELECT * FROM posts WHERE id = $1`, [id]);
    if (!existing) throw new AppError('Post not found', 404, 'NOT_FOUND');
    if (existing.author_id !== req.user.id && req.user.role !== 'admin') {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }

    await query(`DELETE FROM posts WHERE id = $1`, [id]);
    if (existing.featured_image_url) {
      await deleteStoredFile(existing.featured_image_url);
    }
    sendSuccess(res, null, 'Post deleted');
  })
);

router.post(
  '/:id/like',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { rows: existing } = await query(
      `SELECT 1 FROM post_likes WHERE user_id = $1 AND post_id = $2`,
      [req.user.id, id]
    );
    if (existing.length > 0) {
      await query(`DELETE FROM post_likes WHERE user_id = $1 AND post_id = $2`, [req.user.id, id]);
      const { rows: [p] } = await query(
        `UPDATE posts SET likes_count = GREATEST(0, likes_count - 1) WHERE id = $1 RETURNING likes_count`,
        [id]
      );
      return sendSuccess(res, { liked: false, likes_count: p?.likes_count || 0 });
    }

    await query(`INSERT INTO post_likes (user_id, post_id) VALUES ($1, $2)`, [req.user.id, id]);
    const { rows: [p] } = await query(
      `UPDATE posts SET likes_count = likes_count + 1 WHERE id = $1 RETURNING likes_count`,
      [id]
    );
    recordPostEvent({
      postId: id,
      userId: req.user.id,
      sessionHash: buildSessionHash(req),
      eventType: 'like',
    }).catch(() => {});
    updateUserInterestVector(req.user.id).catch(() => {});
    sendSuccess(res, { liked: true, likes_count: p?.likes_count || 0 });
  })
);

router.post(
  '/:id/bookmark',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { rows: existing } = await query(
      `SELECT 1 FROM post_bookmarks WHERE user_id = $1 AND post_id = $2`,
      [req.user.id, id]
    );
    if (existing.length > 0) {
      await query(`DELETE FROM post_bookmarks WHERE user_id = $1 AND post_id = $2`, [req.user.id, id]);
      const { rows: [p] } = await query(
        `UPDATE posts SET bookmarks_count = GREATEST(0, bookmarks_count - 1) WHERE id = $1 RETURNING bookmarks_count`,
        [id]
      );
      return sendSuccess(res, { bookmarked: false, bookmarks_count: p?.bookmarks_count || 0 });
    }

    await query(`INSERT INTO post_bookmarks (user_id, post_id) VALUES ($1, $2)`, [req.user.id, id]);
    const { rows: [p] } = await query(
      `UPDATE posts SET bookmarks_count = bookmarks_count + 1 WHERE id = $1 RETURNING bookmarks_count`,
      [id]
    );
    recordPostEvent({
      postId: id,
      userId: req.user.id,
      sessionHash: buildSessionHash(req),
      eventType: 'bookmark',
    }).catch(() => {});
    updateUserInterestVector(req.user.id).catch(() => {});
    sendSuccess(res, { bookmarked: true, bookmarks_count: p?.bookmarks_count || 0 });
  })
);

router.post(
  '/:id/read-complete',
  optionalAuth,
  asyncHandler(async (req, res) => {
    await recordPostEvent({
      postId: req.params.id,
      userId: req.user?.id || null,
      sessionHash: buildSessionHash(req),
      eventType: 'read_complete',
    });
    if (req.user) {
      updateUserInterestVector(req.user.id).catch(() => {});
    }
    sendSuccess(res, { recorded: true });
  })
);

export default router;
