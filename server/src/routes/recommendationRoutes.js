import express from 'express';
import { query } from '../db/pool.js';
import { asyncHandler, sendSuccess } from '../utils/errors.js';
import { optionalAuth } from '../middleware/authMiddleware.js';
import { getPersonalizedFeed, getRelatedPosts, semanticSearchPosts } from '../services/embeddingService.js';

const router = express.Router();

router.get(
  '/for-you',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const limit = Math.min(20, Number(req.query.limit) || 12);
    const posts = await getPersonalizedFeed(req.user?.id || null, limit);
    sendSuccess(res, { posts });
  })
);

router.get(
  '/related/:postId',
  asyncHandler(async (req, res) => {
    const limit = Math.min(8, Number(req.query.limit) || 4);
    const posts = await getRelatedPosts(req.params.postId, limit);
    sendSuccess(res, { posts });
  })
);

router.get(
  '/semantic-search',
  asyncHandler(async (req, res) => {
    const q = (req.query.q || '').trim();
    if (!q) return sendSuccess(res, { posts: [] });
    const posts = await semanticSearchPosts(q, 10);
    sendSuccess(res, { posts });
  })
);

router.get(
  '/trending-tags',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(
      `SELECT t.id, t.name, t.slug, COUNT(pt.post_id)::int AS count
       FROM tags t
       JOIN post_tags pt ON pt.tag_id = t.id
       JOIN posts p ON p.id = pt.post_id AND p.status = 'published'
       GROUP BY t.id
       ORDER BY count DESC
       LIMIT 15`
    );
    sendSuccess(res, { tags: rows });
  })
);

export default router;
