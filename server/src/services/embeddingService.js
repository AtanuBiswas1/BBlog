import { query } from '../db/pool.js';
import { getGeminiClient, GEMINI_MODELS, hasGeminiKey } from './geminiClient.js';
import { chunkText } from '../utils/text.js';

export async function embedText(text) {
  const ai = getGeminiClient();
  if (!ai) return null;

  const response = await ai.models.embedContent({
    model: GEMINI_MODELS.embed,
    contents: text,
    config: { outputDimensionality: 768 },
  });

  const values = response?.embeddings?.[0]?.values || response?.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) return null;
  return values;
}

function toVectorLiteral(vec) {
  return `[${vec.join(',')}]`;
}

export async function indexPostEmbeddings(post) {
  if (!hasGeminiKey()) return;
  const fullText = `${post.title}\n\n${post.excerpt || ''}\n\n${post.content || ''}`;
  const chunks = chunkText(fullText, 850, 120);
  if (chunks.length === 0) return;

  await query(`DELETE FROM post_embeddings WHERE post_id = $1`, [post.id]);

  for (let i = 0; i < chunks.length; i++) {
    const vec = await embedText(chunks[i]);
    if (!vec) continue;
    await query(
      `INSERT INTO post_embeddings (post_id, chunk_index, chunk_text, embedding)
       VALUES ($1, $2, $3, $4::vector)`,
      [post.id, i, chunks[i], toVectorLiteral(vec)]
    );
  }
}

export async function updateUserInterestVector(userId) {
  if (!hasGeminiKey()) return;
  // Average embeddings of posts the user recently liked or bookmarked
  const { rows } = await query(
    `WITH interacted AS (
       SELECT post_id FROM post_likes WHERE user_id = $1
       UNION
       SELECT post_id FROM post_bookmarks WHERE user_id = $1
     )
     SELECT AVG(pe.embedding) AS avg_vec
     FROM post_embeddings pe
     WHERE pe.post_id IN (SELECT post_id FROM interacted)
       AND pe.chunk_index = 0`,
    [userId]
  );

  const avgVec = rows[0]?.avg_vec;
  if (avgVec) {
    await query(`UPDATE users SET interest_embedding = $1 WHERE id = $2`, [avgVec, userId]);
  }
}

export async function semanticSearchPosts(queryText, limit = 10) {
  if (!hasGeminiKey()) {
    // Fallback to Postgres full-text search
    const { rows } = await query(
      `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image_url, p.is_premium,
              p.reading_time_mins, p.views_count, p.likes_count, p.comments_count, p.published_at,
              u.name AS author_name, u.username AS author_username, u.avatar_url AS author_avatar,
              COALESCE(ARRAY_AGG(t.name) FILTER (WHERE t.name IS NOT NULL), '{}') AS tags
       FROM posts p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN post_tags pt ON pt.post_id = p.id
       LEFT JOIN tags t ON t.id = pt.tag_id
       WHERE p.status = 'published'
         AND (p.search_vector @@ plainto_tsquery('english', $1) OR p.title ILIKE '%' || $1 || '%')
       GROUP BY p.id, u.id
       ORDER BY p.published_at DESC
       LIMIT $2`,
      [queryText, limit]
    );
    return rows;
  }

  const vec = await embedText(queryText);
  if (!vec) return [];
  const vecStr = toVectorLiteral(vec);

  const { rows } = await query(
    `WITH best_chunks AS (
       SELECT post_id, MIN(embedding <=> $1::vector) AS dist
       FROM post_embeddings
       GROUP BY post_id
     )
     SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image_url, p.is_premium,
            p.reading_time_mins, p.views_count, p.likes_count, p.comments_count, p.published_at,
            u.name AS author_name, u.username AS author_username, u.avatar_url AS author_avatar,
            COALESCE(ARRAY_AGG(t.name) FILTER (WHERE t.name IS NOT NULL), '{}') AS tags,
            (1 - bc.dist) AS similarity
     FROM best_chunks bc
     JOIN posts p ON p.id = bc.post_id AND p.status = 'published'
     JOIN users u ON u.id = p.author_id
     LEFT JOIN post_tags pt ON pt.post_id = p.id
     LEFT JOIN tags t ON t.id = pt.tag_id
     GROUP BY p.id, u.id, bc.dist
     ORDER BY bc.dist ASC
     LIMIT $2`,
    [vecStr, limit]
  );

  return rows;
}

export async function retrieveRagChunks(queryText, postId = null, topK = 5) {
  if (!hasGeminiKey()) return [];
  const vec = await embedText(queryText);
  if (!vec) return [];
  const vecStr = toVectorLiteral(vec);

  if (postId) {
    const { rows } = await query(
      `SELECT pe.chunk_text, p.id AS post_id, p.title, p.slug,
              (1 - (pe.embedding <=> $1::vector)) AS score
       FROM post_embeddings pe
       JOIN posts p ON p.id = pe.post_id
       WHERE pe.post_id = $2
       ORDER BY pe.embedding <=> $1::vector ASC
       LIMIT $3`,
      [vecStr, postId, topK]
    );
    return rows;
  }

  const { rows } = await query(
    `SELECT pe.chunk_text, p.id AS post_id, p.title, p.slug,
            (1 - (pe.embedding <=> $1::vector)) AS score
     FROM post_embeddings pe
     JOIN posts p ON p.id = pe.post_id AND p.status = 'published'
     ORDER BY pe.embedding <=> $1::vector ASC
     LIMIT $2`,
    [vecStr, topK]
  );
  return rows;
}

export async function getPersonalizedFeed(userId = null, limit = 12) {
  if (userId) {
    const { rows: [userRow] } = await query(
      `SELECT interest_embedding FROM users WHERE id = $1`,
      [userId]
    );
    if (userRow?.interest_embedding) {
      const { rows } = await query(
        `WITH post_scores AS (
           SELECT pe.post_id, (1 - (pe.embedding <=> $1::vector)) AS sim
           FROM post_embeddings pe
           WHERE pe.chunk_index = 0
         )
         SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image_url, p.is_premium,
                p.reading_time_mins, p.views_count, p.likes_count, p.comments_count, p.published_at,
                u.name AS author_name, u.username AS author_username, u.avatar_url AS author_avatar,
                COALESCE(ARRAY_AGG(t.name) FILTER (WHERE t.name IS NOT NULL), '{}') AS tags,
                'Matches your reading interests' AS recommendation_reason
         FROM posts p
         JOIN users u ON u.id = p.author_id
         LEFT JOIN post_scores ps ON ps.post_id = p.id
         LEFT JOIN post_tags pt ON pt.post_id = p.id
         LEFT JOIN tags t ON t.id = pt.tag_id
         WHERE p.status = 'published'
         GROUP BY p.id, u.id, ps.sim
         ORDER BY COALESCE(ps.sim, 0) * 0.7 + ((p.views_count + p.likes_count * 3) / 1000.0) * 0.3 DESC,
                  p.published_at DESC
         LIMIT $2`,
        [userRow.interest_embedding, limit]
      );
      if (rows.length > 0) return rows;
    }
  }

  // Fallback / Cold-start: Hybrid Trending + Tag Affinity
  const { rows } = await query(
    `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image_url, p.is_premium,
            p.reading_time_mins, p.views_count, p.likes_count, p.comments_count, p.published_at,
            u.name AS author_name, u.username AS author_username, u.avatar_url AS author_avatar,
            COALESCE(ARRAY_AGG(t.name) FILTER (WHERE t.name IS NOT NULL), '{}') AS tags,
            'Trending across BBlog' AS recommendation_reason
     FROM posts p
     JOIN users u ON u.id = p.author_id
     LEFT JOIN post_tags pt ON pt.post_id = p.id
     LEFT JOIN tags t ON t.id = pt.tag_id
     WHERE p.status = 'published'
     GROUP BY p.id, u.id
     ORDER BY ((p.views_count + p.likes_count * 3 + p.comments_count * 5 + p.bookmarks_count * 4)::float /
       POWER(GREATEST(EXTRACT(EPOCH FROM (NOW() - COALESCE(p.published_at, p.created_at))) / 3600, 1) + 2, 1.5)) DESC
     LIMIT $1`,
    [limit]
  );
  return rows;
}

export async function getRelatedPosts(postId, limit = 4) {
  const { rows: [vecRow] } = await query(
    `SELECT embedding FROM post_embeddings WHERE post_id = $1 AND chunk_index = 0 LIMIT 1`,
    [postId]
  );

  if (vecRow?.embedding) {
    const { rows } = await query(
      `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image_url, p.is_premium,
              p.reading_time_mins, p.views_count, p.likes_count, p.published_at,
              u.name AS author_name, u.username AS author_username
       FROM post_embeddings pe
       JOIN posts p ON p.id = pe.post_id
       JOIN users u ON u.id = p.author_id
       WHERE pe.chunk_index = 0 AND pe.post_id <> $1 AND p.status = 'published'
       ORDER BY pe.embedding <=> $2::vector ASC
       LIMIT $3`,
      [postId, vecRow.embedding, limit]
    );
    if (rows.length > 0) return rows;
  }

  // Fallback by shared tags or recent
  const { rows } = await query(
    `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image_url, p.is_premium,
            p.reading_time_mins, p.views_count, p.likes_count, p.published_at,
            u.name AS author_name, u.username AS author_username
     FROM posts p
     JOIN users u ON u.id = p.author_id
     WHERE p.id <> $1 AND p.status = 'published'
     ORDER BY p.likes_count DESC, p.published_at DESC
     LIMIT $2`,
    [postId, limit]
  );
  return rows;
}
