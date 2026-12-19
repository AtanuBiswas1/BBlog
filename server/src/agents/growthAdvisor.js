import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { GEMINI_MODELS, hasGeminiKey } from '../services/geminiClient.js';

export async function generateGrowthInsights(analytics, authorName = 'Creator') {
  if (!hasGeminiKey()) {
    return {
      summary: `Hi ${authorName}! You recorded ${analytics.kpis.views} views and ${analytics.kpis.likes} likes over the last ${analytics.days} days.`,
      recommendations: [
        'Add GEMINI_API_KEY in server/.env to unlock personalized LangChain growth diagnostics.',
        'Publish follow-up deep dives on your top-viewed articles to boost return readers.',
        'Use tags consistently so the recommendation engine clusters your content accurately.',
      ],
      next_topic_ideas: [
        'How I Built a Full-Stack Blog with Neon Postgres & pgvector',
        'Lessons Learned Scaling React Query & Zustand',
      ],
    };
  }

  const model = new ChatGoogleGenerativeAI({
    model: GEMINI_MODELS.text,
    apiKey: process.env.GEMINI_API_KEY,
    temperature: 0.4,
  });

  const topArticles = analytics.articles.slice(0, 5).map((a) => ({
    title: a.title,
    views: a.views_count,
    likes: a.likes_count,
    comments: a.comments_count,
    growth_7d_pct: a.growth_7d_pct,
    completion_rate: a.completion_rate,
  }));

  const res = await model.invoke(
    `Analyze this blog creator's performance data and return ONLY valid JSON (no markdown fences) with keys:
"summary" (2 concise sentences summarizing performance & growth),
"recommendations" (array of 3 specific actionable tips),
"next_topic_ideas" (array of 3 high-potential article title ideas).

Author: ${authorName}
Period: Last ${analytics.days} days
KPIs: ${JSON.stringify(analytics.kpis)}
Top Articles: ${JSON.stringify(topArticles)}
Referrers: ${JSON.stringify(analytics.referrers)}`
  );

  const raw = (typeof res.content === 'string' ? res.content : String(res.content))
    .replace(/^```json\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  try {
    return JSON.parse(raw);
  } catch {
    return {
      summary: raw.slice(0, 300),
      recommendations: ['Keep publishing consistently and track your 7-day read completion rate.'],
      next_topic_ideas: ['Deep Dive into Your Top Performing Topic'],
    };
  }
}
