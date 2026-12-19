import crypto from 'crypto';
import { query } from '../db/pool.js';

export function buildSessionHash(req) {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
  const ua = req.headers['user-agent'] || 'ua';
  return crypto.createHash('sha256').update(`${ip}:${ua}`).digest('hex').slice(0, 32);
}

export async function recordPostEvent({ postId, userId = null, sessionHash, eventType, referrer = 'direct' }) {
  // Deduplicate 'view' events per session within 1 hour
  if (eventType === 'view') {
    const { rows: recent } = await query(
      `SELECT 1 FROM post_events
       WHERE post_id = $1 AND session_hash = $2 AND event_type = 'view'
         AND created_at > NOW() - INTERVAL '1 hour'
       LIMIT 1`,
      [postId, sessionHash]
    );
    if (recent.length > 0) {
      return { counted: false };
    }
  }

  // Check if this session ever viewed this post today for unique_views
  let isUniqueToday = false;
  if (eventType === 'view') {
    const { rows: todayViews } = await query(
      `SELECT 1 FROM post_events
       WHERE post_id = $1 AND session_hash = $2 AND event_type = 'view'
         AND created_at >= CURRENT_DATE
       LIMIT 1`,
      [postId, sessionHash]
    );
    isUniqueToday = todayViews.length === 0;
  }

  await query(
    `INSERT INTO post_events (post_id, user_id, session_hash, event_type, referrer)
     VALUES ($1, $2, $3, $4, $5)`,
    [postId, userId, sessionHash, eventType, referrer]
  );

  const colMap = {
    view: 'views',
    like: 'likes',
    comment: 'comments',
    bookmark: 'bookmarks',
    read_complete: 'read_completes',
  };
  const col = colMap[eventType];
  if (col) {
    await query(
      `INSERT INTO post_daily_stats (post_id, stat_date, ${col}, unique_views)
       VALUES ($1, CURRENT_DATE, 1, $2)
       ON CONFLICT (post_id, stat_date) DO UPDATE SET
         ${col} = post_daily_stats.${col} + 1,
         unique_views = post_daily_stats.unique_views + EXCLUDED.unique_views`,
      [postId, isUniqueToday ? 1 : 0]
    );
  }

  if (eventType === 'view') {
    await query(`UPDATE posts SET views_count = views_count + 1 WHERE id = $1`, [postId]);
  }

  return { counted: true };
}

export async function getAuthorAnalytics(userId, days = 30) {
  const safeDays = Math.min(Math.max(Number(days) || 30, 7), 365);

  // Current period vs previous period totals for % growth calculation
  const { rows: [comparison] } = await query(
    `WITH author_posts AS (
       SELECT id FROM posts WHERE author_id = $1
     ),
     curr AS (
       SELECT
         COALESCE(SUM(views), 0)::int AS views,
         COALESCE(SUM(unique_views), 0)::int AS unique_views,
         COALESCE(SUM(likes), 0)::int AS likes,
         COALESCE(SUM(comments), 0)::int AS comments,
         COALESCE(SUM(bookmarks), 0)::int AS bookmarks,
         COALESCE(SUM(read_completes), 0)::int AS read_completes
       FROM post_daily_stats
       WHERE post_id IN (SELECT id FROM author_posts)
         AND stat_date >= CURRENT_DATE - ($2::int - 1)
     ),
     prev AS (
       SELECT
         COALESCE(SUM(views), 0)::int AS views,
         COALESCE(SUM(unique_views), 0)::int AS unique_views,
         COALESCE(SUM(likes), 0)::int AS likes,
         COALESCE(SUM(comments), 0)::int AS comments,
         COALESCE(SUM(bookmarks), 0)::int AS bookmarks
       FROM post_daily_stats
       WHERE post_id IN (SELECT id FROM author_posts)
         AND stat_date >= CURRENT_DATE - ($2::int * 2 - 1)
         AND stat_date < CURRENT_DATE - ($2::int - 1)
     )
     SELECT
       curr.*,
       prev.views AS prev_views,
       prev.likes AS prev_likes,
       prev.comments AS prev_comments,
       prev.bookmarks AS prev_bookmarks
     FROM curr, prev`,
    [userId, safeDays]
  );

  const calcGrowth = (currVal, prevVal) => {
    if (!prevVal) return currVal > 0 ? 100 : 0;
    return Math.round(((currVal - prevVal) / prevVal) * 100);
  };

  // Time-series chart data
  const { rows: timeseries } = await query(
    `WITH dates AS (
       SELECT generate_series(
         CURRENT_DATE - ($2::int - 1),
         CURRENT_DATE,
         '1 day'::interval
       )::date AS stat_date
     )
     SELECT
       to_char(d.stat_date, 'YYYY-MM-DD') AS date,
       COALESCE(SUM(s.views), 0)::int AS views,
       COALESCE(SUM(s.unique_views), 0)::int AS unique_views,
       COALESCE(SUM(s.likes), 0)::int AS likes,
       COALESCE(SUM(s.comments), 0)::int AS comments,
       COALESCE(SUM(s.bookmarks), 0)::int AS bookmarks
     FROM dates d
     LEFT JOIN post_daily_stats s
       ON s.stat_date = d.stat_date
       AND s.post_id IN (SELECT id FROM posts WHERE author_id = $1)
     GROUP BY d.stat_date
     ORDER BY d.stat_date ASC`,
    [userId, safeDays]
  );

  // Per-article breakdown with recent 7d vs previous 7d growth
  const { rows: articles } = await query(
    `SELECT
       p.id, p.title, p.slug, p.status, p.is_premium, p.published_at,
       p.views_count, p.likes_count, p.comments_count, p.bookmarks_count,
       COALESCE((
         SELECT SUM(views) FROM post_daily_stats
         WHERE post_id = p.id AND stat_date >= CURRENT_DATE - 6
       ), 0)::int AS views_7d,
       COALESCE((
         SELECT SUM(views) FROM post_daily_stats
         WHERE post_id = p.id AND stat_date >= CURRENT_DATE - 13 AND stat_date < CURRENT_DATE - 6
       ), 0)::int AS views_prev_7d,
       COALESCE((
         SELECT SUM(read_completes) FROM post_daily_stats WHERE post_id = p.id
       ), 0)::int AS read_completes
     FROM posts p
     WHERE p.author_id = $1
     ORDER BY p.views_count DESC, p.created_at DESC`,
    [userId]
  );

  const enrichedArticles = articles.map((a) => ({
    ...a,
    growth_7d_pct: calcGrowth(a.views_7d, a.views_prev_7d),
    completion_rate:
      a.views_count > 0 ? Math.min(100, Math.round((a.read_completes / a.views_count) * 100)) : 0,
  }));

  const { rows: [followersRow] } = await query(
    `SELECT COUNT(*)::int AS followers FROM user_follows WHERE following_id = $1`,
    [userId]
  );

  const { rows: referrers } = await query(
    `SELECT COALESCE(NULLIF(referrer, ''), 'direct') AS source, COUNT(*)::int AS count
     FROM post_events
     WHERE post_id IN (SELECT id FROM posts WHERE author_id = $1)
       AND event_type = 'view'
       AND created_at >= CURRENT_DATE - $2::int
     GROUP BY source
     ORDER BY count DESC
     LIMIT 6`,
    [userId, safeDays]
  );

  return {
    days: safeDays,
    kpis: {
      views: comparison.views,
      views_growth_pct: calcGrowth(comparison.views, comparison.prev_views),
      unique_views: comparison.unique_views,
      likes: comparison.likes,
      likes_growth_pct: calcGrowth(comparison.likes, comparison.prev_likes),
      comments: comparison.comments,
      comments_growth_pct: calcGrowth(comparison.comments, comparison.prev_comments),
      bookmarks: comparison.bookmarks,
      bookmarks_growth_pct: calcGrowth(comparison.bookmarks, comparison.prev_bookmarks),
      followers: followersRow?.followers || 0,
    },
    timeseries,
    articles: enrichedArticles,
    referrers,
  };
}
