import { query } from '../db/pool.js';
import { AppError } from '../utils/errors.js';

export async function getMonthlyAiUsage(userId) {
  const { rows } = await query(
    `SELECT COALESCE(SUM(credits_cost), 0)::int AS used_credits
     FROM ai_usage_logs
     WHERE user_id = $1
       AND created_at >= date_trunc('month', NOW())`,
    [userId]
  );
  return rows[0]?.used_credits || 0;
}

export function requireAiQuota(creditsCost = 1, featureName = 'ai') {
  return async (req, _res, next) => {
    try {
      if (!req.user) {
        return next(new AppError('Sign in required to use AI tools', 401, 'UNAUTHORIZED'));
      }
      const limit = req.user.ai_credits_monthly || 20;
      const used = await getMonthlyAiUsage(req.user.id);
      if (used + creditsCost > limit) {
        return next(
          new AppError(
            `Monthly AI credit limit reached (${used}/${limit}). Upgrade to Pro for more credits.`,
            402,
            'AI_QUOTA_EXCEEDED'
          )
        );
      }
      req.aiFeature = featureName;
      req.aiCreditsCost = creditsCost;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export async function logAiUsage(userId, feature, creditsCost = 1, tokensUsed = 0) {
  try {
    await query(
      `INSERT INTO ai_usage_logs (user_id, feature, credits_cost, tokens_used)
       VALUES ($1, $2, $3, $4)`,
      [userId, feature, creditsCost, tokensUsed]
    );
  } catch (err) {
    console.error('Failed to log AI usage:', err.message);
  }
}
