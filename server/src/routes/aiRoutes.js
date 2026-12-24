import express from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { asyncHandler, AppError, sendSuccess } from '../utils/errors.js';
import { validateBody } from '../middleware/validate.js';
import { requireAuth, requireAdmin } from '../middleware/authMiddleware.js';
import { requireAiQuota, logAiUsage } from '../middleware/quotaMiddleware.js';
import { getGeminiClient, GEMINI_MODELS, hasGeminiKey } from '../services/geminiClient.js';
import { reindexAllPublishedPosts } from '../services/embeddingService.js';
import { saveUploadedBuffer } from '../services/storageService.js';
import { stripHtml } from '../utils/text.js';
import { streamCoWriterGraph } from '../agents/coWriterGraph.js';
import { runRagChat } from '../agents/ragChatGraph.js';

const router = express.Router();

router.get('/status', (_req, res) => {
  sendSuccess(res, {
    gemini_configured: hasGeminiKey(),
    models: GEMINI_MODELS,
  });
});

router.post(
  '/reindex',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const result = await reindexAllPublishedPosts(50);
    sendSuccess(res, result, `Indexed ${result.indexed} posts into Neon pgvector`);
  })
);

router.post(
  '/cowriter/stream',
  requireAuth,
  requireAiQuota(3, 'cowriter'),
  async (req, res) => {
    const { topic, audience, tone } = req.body || {};
    if (!topic || String(topic).trim().length < 3) {
      return res.status(400).json({ success: false, message: 'Topic must be at least 3 characters' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    try {
      for await (const event of streamCoWriterGraph({ topic, audience, tone })) {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
      await logAiUsage(req.user.id, 'cowriter', req.aiCreditsCost);
      res.write(`data: ${JSON.stringify({ step: 'done' })}\n\n`);
      res.end();
    } catch (err) {
      res.write(`data: ${JSON.stringify({ step: 'error', message: err.message })}\n\n`);
      res.end();
    }
  }
);

router.post(
  '/editor-assist',
  requireAuth,
  requireAiQuota(1, 'cowriter'),
  validateBody(
    z.object({
      text: z.string().min(5).max(8000),
      action: z.enum(['improve', 'shorten', 'expand', 'grammar', 'bullets']),
    })
  ),
  asyncHandler(async (req, res) => {
    const { text, action } = req.body;
    const ai = getGeminiClient();
    if (!ai) {
      return sendSuccess(res, {
        result: `${text} (Demo: set GEMINI_API_KEY in server/.env for live AI rewriting)`,
      });
    }

    const prompts = {
      improve: 'Improve clarity, flow, and punchiness while keeping the original meaning.',
      shorten: 'Make this more concise without losing key information.',
      expand: 'Expand with clearer explanation and a practical detail or example.',
      grammar: 'Fix grammar, punctuation, and awkward phrasing only.',
      bullets: 'Convert the key points into a clean HTML bulleted list (<ul><li>...</li></ul>).',
    };

    const interaction = await ai.interactions.create({
      model: GEMINI_MODELS.fast,
      input: `${prompts[action]}\nReturn ONLY the revised text/HTML.\n\nText:\n${text}`,
    });

    await logAiUsage(req.user.id, 'cowriter', req.aiCreditsCost);
    sendSuccess(res, { result: interaction.output_text || text });
  })
);

router.post(
  '/summary',
  requireAuth,
  requireAiQuota(1, 'summary'),
  validateBody(
    z.object({
      post_id: z.string().uuid(),
      mode: z.enum(['tldr', 'eli5', 'deep_dive']).default('tldr'),
    })
  ),
  asyncHandler(async (req, res) => {
    const { post_id, mode } = req.body;
    const { rows: [post] } = await query(`SELECT id, title, content, ai_summary FROM posts WHERE id = $1`, [post_id]);
    if (!post) throw new AppError('Post not found', 404, 'NOT_FOUND');

    if (mode === 'tldr' && post.ai_summary) {
      return sendSuccess(res, { summary: post.ai_summary, cached: true });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return sendSuccess(res, {
        summary: `• Summary preview for "${post.title}". Configure GEMINI_API_KEY in server/.env for live Gemini summaries.`,
      });
    }

    const modePrompts = {
      tldr: 'Summarize this article into 3-4 crisp bullet takeaways.',
      eli5: 'Explain the core ideas of this article in simple beginner-friendly language using an everyday analogy.',
      deep_dive: 'Extract the technical architecture insights, trade-offs, and key implementation takeaways.',
    };

    const interaction = await ai.interactions.create({
      model: GEMINI_MODELS.fast,
      input: `${modePrompts[mode]}\n\nTitle: ${post.title}\n\nArticle:\n${stripHtml(post.content).slice(0, 6000)}`,
    });

    const summaryText = interaction.output_text || 'Unable to generate summary.';
    if (mode === 'tldr') {
      await query(`UPDATE posts SET ai_summary = $1 WHERE id = $2`, [summaryText, post.id]);
    }
    await logAiUsage(req.user.id, 'summary', req.aiCreditsCost);
    sendSuccess(res, { summary: summaryText, cached: false });
  })
);

router.post(
  '/rag-chat',
  requireAuth,
  requireAiQuota(1, 'rag_chat'),
  validateBody(
    z.object({
      question: z.string().min(2).max(1000),
      post_id: z.string().uuid().nullable().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const result = await runRagChat({
      question: req.body.question,
      postId: req.body.post_id || null,
    });
    await logAiUsage(req.user.id, 'rag_chat', req.aiCreditsCost);
    sendSuccess(res, result);
  })
);

router.post(
  '/generate-cover',
  requireAuth,
  requireAiQuota(4, 'image'),
  validateBody(
    z.object({
      title: z.string().min(3).max(200),
      style: z.string().max(120).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    if (!hasGeminiKey()) {
      throw new AppError('GEMINI_API_KEY is required to generate AI cover images', 400, 'GEMINI_KEY_MISSING');
    }
    const ai = getGeminiClient();
    const prompt = `Modern editorial blog cover illustration for an article titled "${req.body.title}". ${
      req.body.style || 'Clean minimalist tech aesthetic, crisp lighting, subtle gradients, no text overlay'
    }.`;

    const interaction = await ai.interactions.create({
      model: GEMINI_MODELS.image,
      input: prompt,
      response_modalities: ['image'],
      response_format: {
        type: 'image',
        aspect_ratio: '16:9',
        image_size: '1K',
      },
    });

    const b64 = interaction?.output_image?.data;
    if (!b64) {
      throw new AppError('Image generation returned no image data', 502, 'AI_IMAGE_FAILED');
    }

    const buffer = Buffer.from(b64, 'base64');
    const saved = await saveUploadedBuffer(buffer, {
      filename: 'ai-cover.png',
      mimeType: interaction.output_image.mime_type || 'image/png',
    });

    await logAiUsage(req.user.id, 'image', req.aiCreditsCost);
    sendSuccess(res, saved, 'AI cover image generated');
  })
);

router.post(
  '/generate-audio',
  requireAuth,
  requireAiQuota(3, 'tts'),
  validateBody(z.object({ post_id: z.string().uuid() })),
  asyncHandler(async (req, res) => {
    const { rows: [post] } = await query(`SELECT id, title, content, audio_url FROM posts WHERE id = $1`, [
      req.body.post_id,
    ]);
    if (!post) throw new AppError('Post not found', 404, 'NOT_FOUND');

    if (post.audio_url) {
      return sendSuccess(res, { audio_url: post.audio_url, cached: true });
    }

    if (!hasGeminiKey()) {
      throw new AppError('GEMINI_API_KEY is required for TTS audio generation', 400, 'GEMINI_KEY_MISSING');
    }

    const ai = getGeminiClient('v1beta');
    const transcript = `${post.title}. ${stripHtml(post.content)}`.slice(0, 3500);

    const interaction = await ai.interactions.create({
      model: GEMINI_MODELS.tts,
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text: transcript,
              annotations: [{ type: 'speech_metadata', style: 'clear, warm, editorial podcast narrator' }],
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: 'Kore' }] },
    });

    const b64 = interaction?.output_audio?.data;
    if (!b64) {
      throw new AppError('Audio generation failed', 502, 'AI_TTS_FAILED');
    }

    const saved = await saveUploadedBuffer(Buffer.from(b64, 'base64'), {
      filename: `post-${post.id.slice(0, 8)}.wav`,
      mimeType: 'audio/wav',
    });

    await query(`UPDATE posts SET audio_url = $1 WHERE id = $2`, [saved.url, post.id]);
    await logAiUsage(req.user.id, 'tts', req.aiCreditsCost);
    sendSuccess(res, { audio_url: saved.url, cached: false }, 'Audio narration generated');
  })
);

export default router;
