import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { pool } from './pool.js';
import { runMigrations } from './migrate.js';

export async function seedDatabase() {
  await runMigrations();

  // Seed Subscription Plans
  const plans = [
    {
      id: 'free',
      name: 'Free Explorer',
      description: 'Read public articles, publish drafts, and try starter AI tools.',
      price_inr: 0,
      price_usd: 0,
      billing_interval: 'free',
      ai_credits_monthly: 20,
      features: [
        'Read all public articles',
        'Publish unlimited free posts',
        '20 AI credits / month (Summaries, Search)',
        'Basic post analytics',
      ],
    },
    {
      id: 'pro_monthly',
      name: 'Pro Creator',
      description: 'Unlock member-only articles, LangGraph Co-Writer, AI media & deep analytics.',
      price_inr: 29900,
      price_usd: 900,
      billing_interval: 'month',
      ai_credits_monthly: 500,
      features: [
        'Access all Members-Only premium posts',
        '500 AI credits / month',
        'LangGraph AI Co-Writer & SEO generator',
        'AI Cover Image & Audio TTS narration',
        'Full Analytics Dashboard + AI Growth Advisor',
      ],
    },
    {
      id: 'pro_yearly',
      name: 'Pro Creator Annual',
      description: 'Everything in Pro Creator with 2 months free and priority AI quotas.',
      price_inr: 299900,
      price_usd: 8900,
      billing_interval: 'year',
      ai_credits_monthly: 1000,
      features: [
        'Everything in Pro Creator',
        '1,000 AI credits / month',
        '2 months free vs monthly billing',
        'Verified Pro Creator badge',
      ],
    },
  ];

  for (const plan of plans) {
    await pool.query(
      `INSERT INTO plans (id, name, description, price_inr, price_usd, billing_interval, ai_credits_monthly, features)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         description = EXCLUDED.description,
         price_inr = EXCLUDED.price_inr,
         price_usd = EXCLUDED.price_usd,
         ai_credits_monthly = EXCLUDED.ai_credits_monthly,
         features = EXCLUDED.features`,
      [
        plan.id,
        plan.name,
        plan.description,
        plan.price_inr,
        plan.price_usd,
        plan.billing_interval,
        plan.ai_credits_monthly,
        JSON.stringify(plan.features),
      ]
    );
  }

  // Seed Demo Author if none exists
  const { rows: existingUsers } = await pool.query(`SELECT id FROM users LIMIT 1`);
  if (existingUsers.length === 0) {
    const hash = await bcrypt.hash('Demo@1234', 10);
    const { rows: [user] } = await pool.query(
      `INSERT INTO users (name, username, email, password_hash, bio, role)
       VALUES ($1, $2, $3, $4, $5, 'admin')
       RETURNING id`,
      [
        'Atanu Biswas',
        'atanu',
        'demo@bblog.dev',
        hash,
        'Full-stack builder exploring Neon Postgres, LangGraph agents, and modern React.',
      ]
    );

    await pool.query(
      `INSERT INTO subscriptions (user_id, plan_id, gateway, status)
       VALUES ($1, 'pro_monthly', 'demo', 'active')`,
      [user.id]
    );

    const samplePosts = [
      {
        title: 'Migrating from Appwrite to Neon Postgres + pgvector',
        slug: 'migrating-appwrite-to-neon-postgres-pgvector',
        excerpt: 'How to replace a BaaS backend with your own Express API, Neon Serverless Postgres, and semantic vector search.',
        content: `<h2>Why Move to Neon Postgres?</h2><p>Moving from a managed BaaS to your own backend gives you full SQL control, relational joins for analytics, and native <strong>pgvector</strong> support for AI recommendations and RAG.</p><h3>Key Steps</h3><ul><li>Design clean relational tables for posts, tags, comments, and daily analytics rollups.</li><li>Generate 768-dimensional embeddings via Gemini and store them in Neon.</li><li>Serve personalized feeds using cosine distance queries.</li></ul>`,
        is_premium: false,
        tags: ['Postgres', 'Backend', 'Architecture'],
        views: 340,
        likes: 42,
      },
      {
        title: 'Building Stateful AI Co-Writers with LangGraph & Gemini',
        slug: 'building-stateful-ai-co-writers-langgraph-gemini',
        excerpt: 'Go beyond single-prompt wrappers by orchestrating outline, drafting, critique, and SEO nodes with LangGraph.',
        content: `<h2>Why LangGraph Beats Single Prompts</h2><p>A single LLM call often produces generic blog posts. With <strong>LangGraph</strong>, you split generation into explicit graph nodes: Outline → Draft → Tone Critic → SEO Metadata.</p><p>Each step streams progress to React via Server-Sent Events (SSE) so writers stay in control.</p>`,
        is_premium: true,
        tags: ['LangGraph', 'Gemini', 'AI'],
        views: 520,
        likes: 88,
      },
    ];

    for (const p of samplePosts) {
      const { rows: [post] } = await pool.query(
        `INSERT INTO posts (author_id, title, slug, excerpt, content, status, is_premium, reading_time_mins, views_count, likes_count, published_at)
         VALUES ($1, $2, $3, $4, $5, 'published', $6, 4, $7, $8, NOW() - INTERVAL '2 days')
         RETURNING id`,
        [user.id, p.title, p.slug, p.excerpt, p.content, p.is_premium, p.views, p.likes]
      );

      for (const tagName of p.tags) {
        const tagSlug = tagName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const { rows: [tag] } = await pool.query(
          `INSERT INTO tags (name, slug) VALUES ($1, $2)
           ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
          [tagName, tagSlug]
        );
        await pool.query(
          `INSERT INTO post_tags (post_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [post.id, tag.id]
        );
      }

      // Seed 7 days of analytics stats
      for (let d = 6; d >= 0; d--) {
        await pool.query(
          `INSERT INTO post_daily_stats (post_id, stat_date, views, unique_views, likes, comments, bookmarks)
           VALUES ($1, CURRENT_DATE - $2::int, $3, $4, $5, $6, $7)
           ON CONFLICT DO NOTHING`,
          [post.id, d, 25 + (6 - d) * 12, 18 + (6 - d) * 8, 3 + (6 - d), 1, 2]
        );
      }
    }
  }

  console.log('Database seeded successfully.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
