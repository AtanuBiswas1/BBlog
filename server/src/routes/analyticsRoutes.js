import express from 'express';
import { asyncHandler, sendSuccess } from '../utils/errors.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { requireAiQuota, logAiUsage } from '../middleware/quotaMiddleware.js';
import { getAuthorAnalytics } from '../services/analyticsService.js';
import { generateGrowthInsights } from '../agents/growthAdvisor.js';

const router = express.Router();

router.get(
  '/dashboard',
  requireAuth,
  asyncHandler(async (req, res) => {
    const days = Number(req.query.days) || 30;
    const data = await getAuthorAnalytics(req.user.id, days);
    sendSuccess(res, data);
  })
);

router.post(
  '/ai-insights',
  requireAuth,
  requireAiQuota(2, 'analytics_advisor'),
  asyncHandler(async (req, res) => {
    const days = Number(req.body?.days) || 30;
    const analytics = await getAuthorAnalytics(req.user.id, days);
    const insights = await generateGrowthInsights(analytics, req.user.name);
    await logAiUsage(req.user.id, 'analytics_advisor', req.aiCreditsCost);
    sendSuccess(res, { insights });
  })
);

export default router;
