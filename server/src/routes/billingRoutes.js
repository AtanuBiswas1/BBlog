import express from 'express';
import crypto from 'crypto';
import Stripe from 'stripe';
import Razorpay from 'razorpay';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, AppError, sendSuccess } from '../utils/errors.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validate.js';
import { getMonthlyAiUsage } from '../middleware/quotaMiddleware.js';
import { sendSubscriptionEmail } from '../services/mailService.js';

const router = express.Router();

const stripeClient = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
const razorpayClient =
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    ? new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      })
    : null;

const checkoutSchema = z.object({
  plan_id: z.enum(['free', 'pro_monthly', 'pro_yearly']),
  gateway: z.enum(['demo', 'stripe', 'razorpay']).default('demo'),
});

router.get(
  '/plans',
  asyncHandler(async (_req, res) => {
    const { rows } = await query(`SELECT * FROM plans WHERE is_active = TRUE ORDER BY price_usd ASC`);
    sendSuccess(res, {
      plans: rows,
      available_gateways: {
        demo: true,
        stripe: Boolean(stripeClient),
        razorpay: Boolean(razorpayClient),
      },
    });
  })
);

router.get(
  '/subscription',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows: [sub] } = await query(
      `SELECT s.*, p.name AS plan_name, p.ai_credits_monthly, p.price_usd, p.price_inr, p.billing_interval, p.features
       FROM subscriptions s
       JOIN plans p ON p.id = s.plan_id
       WHERE s.user_id = $1`,
      [req.user.id]
    );
    const { rows: payments } = await query(
      `SELECT id, plan_id, gateway, gateway_payment_id, amount, currency, status, created_at
       FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10`,
      [req.user.id]
    );
    const aiUsed = await getMonthlyAiUsage(req.user.id);
    sendSuccess(res, {
      subscription: sub || { plan_id: 'free', status: 'active', ai_credits_monthly: 20 },
      ai_credits_used: aiUsed,
      payments,
    });
  })
);

router.post(
  '/checkout',
  requireAuth,
  validateBody(checkoutSchema),
  asyncHandler(async (req, res) => {
    const { plan_id, gateway } = req.body;
    const { rows: [plan] } = await query(`SELECT * FROM plans WHERE id = $1`, [plan_id]);
    if (!plan) throw new AppError('Plan not found', 404, 'NOT_FOUND');

    // Free downgrade
    if (plan_id === 'free') {
      await query(
        `UPDATE subscriptions SET plan_id = 'free', status = 'active', cancel_at_period_end = FALSE, updated_at = NOW()
         WHERE user_id = $1`,
        [req.user.id]
      );
      return sendSuccess(res, { mode: 'instant', plan_id: 'free' }, 'Switched to Free plan');
    }

    // Stripe Checkout
    if (gateway === 'stripe' && stripeClient && plan.stripe_price_id) {
      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const session = await stripeClient.checkout.sessions.create({
        mode: 'subscription',
        customer_email: req.user.email,
        line_items: [{ price: plan.stripe_price_id, quantity: 1 }],
        metadata: { user_id: req.user.id, plan_id: plan.id },
        success_url: `${clientUrl}/pricing?status=success`,
        cancel_url: `${clientUrl}/pricing?status=canceled`,
      });
      return sendSuccess(res, { mode: 'stripe', checkout_url: session.url, session_id: session.id });
    }

    // Razorpay Order / Subscription
    if (gateway === 'razorpay' && razorpayClient) {
      const order = await razorpayClient.orders.create({
        amount: plan.price_inr,
        currency: 'INR',
        receipt: `bblog_${req.user.id.slice(0, 8)}_${Date.now()}`,
        notes: { user_id: req.user.id, plan_id: plan.id },
      });
      return sendSuccess(res, {
        mode: 'razorpay',
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        key_id: process.env.RAZORPAY_KEY_ID,
        plan,
      });
    }

    // Demo / Sandbox instant activation (works out-of-the-box for testing)
    const intervalDays = plan.billing_interval === 'year' ? 365 : 30;
    const paymentId = `demo_pay_${crypto.randomBytes(6).toString('hex')}`;

    await withTransaction(async (client) => {
      const { rows: [sub] } = await client.query(
        `INSERT INTO subscriptions (user_id, plan_id, gateway, gateway_subscription_id, status, current_period_start, current_period_end, cancel_at_period_end)
         VALUES ($1, $2, 'demo', $3, 'active', NOW(), NOW() + ($4 || ' days')::interval, FALSE)
         ON CONFLICT (user_id) DO UPDATE SET
           plan_id = EXCLUDED.plan_id,
           gateway = 'demo',
           gateway_subscription_id = EXCLUDED.gateway_subscription_id,
           status = 'active',
           current_period_start = NOW(),
           current_period_end = EXCLUDED.current_period_end,
           cancel_at_period_end = FALSE,
           updated_at = NOW()
         RETURNING id`,
        [req.user.id, plan.id, `demo_sub_${Date.now()}`, String(intervalDays)]
      );

      await client.query(
        `INSERT INTO payments (user_id, subscription_id, plan_id, gateway, gateway_payment_id, amount, currency, status)
         VALUES ($1, $2, $3, 'demo', $4, $5, 'USD', 'succeeded')`,
        [req.user.id, sub.id, plan.id, paymentId, plan.price_usd]
      );
    });

    sendSubscriptionEmail(req.user, plan.name).catch(() => {});

    sendSuccess(res, { mode: 'demo', plan_id: plan.id, payment_id: paymentId }, 'Subscription activated (Demo Mode)');
  })
);

router.post(
  '/razorpay/verify',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan_id } = req.body;
    if (!process.env.RAZORPAY_KEY_SECRET) {
      throw new AppError('Razorpay secret not configured', 400, 'NOT_CONFIGURED');
    }
    const expected = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expected !== razorpay_signature) {
      throw new AppError('Invalid Razorpay signature', 400, 'INVALID_SIGNATURE');
    }

    const { rows: [plan] } = await query(`SELECT * FROM plans WHERE id = $1`, [plan_id]);
    if (!plan) throw new AppError('Plan not found', 404, 'NOT_FOUND');

    const intervalDays = plan.billing_interval === 'year' ? 365 : 30;
    await withTransaction(async (client) => {
      const { rows: [sub] } = await client.query(
        `INSERT INTO subscriptions (user_id, plan_id, gateway, gateway_subscription_id, status, current_period_end)
         VALUES ($1, $2, 'razorpay', $3, 'active', NOW() + ($4 || ' days')::interval)
         ON CONFLICT (user_id) DO UPDATE SET
           plan_id = EXCLUDED.plan_id,
           gateway = 'razorpay',
           gateway_subscription_id = EXCLUDED.gateway_subscription_id,
           status = 'active',
           current_period_end = EXCLUDED.current_period_end,
           updated_at = NOW()
         RETURNING id`,
        [req.user.id, plan.id, razorpay_order_id, String(intervalDays)]
      );
      await client.query(
        `INSERT INTO payments (user_id, subscription_id, plan_id, gateway, gateway_payment_id, amount, currency, status)
         VALUES ($1, $2, $3, 'razorpay', $4, $5, 'INR', 'succeeded')`,
        [req.user.id, sub.id, plan.id, razorpay_payment_id, plan.price_inr]
      );
    });

    sendSuccess(res, { verified: true, plan_id: plan.id }, 'Payment verified and subscription activated');
  })
);

router.post(
  '/cancel',
  requireAuth,
  asyncHandler(async (req, res) => {
    await query(
      `UPDATE subscriptions SET cancel_at_period_end = TRUE, updated_at = NOW() WHERE user_id = $1`,
      [req.user.id]
    );
    sendSuccess(res, { cancel_at_period_end: true }, 'Subscription will cancel at period end');
  })
);

// Webhook handler for Stripe (expects raw body mounted in index.js)
export async function handleStripeWebhook(req, res) {
  if (!stripeClient || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(200).json({ received: true, skipped: 'Stripe not configured' });
  }
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    event = stripeClient.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const userId = session.metadata?.user_id;
    const planId = session.metadata?.plan_id;
    if (userId && planId) {
      await query(
        `INSERT INTO subscriptions (user_id, plan_id, gateway, gateway_subscription_id, gateway_customer_id, status)
         VALUES ($1, $2, 'stripe', $3, $4, 'active')
         ON CONFLICT (user_id) DO UPDATE SET
           plan_id = EXCLUDED.plan_id,
           gateway = 'stripe',
           gateway_subscription_id = EXCLUDED.gateway_subscription_id,
           gateway_customer_id = EXCLUDED.gateway_customer_id,
           status = 'active',
           updated_at = NOW()`,
        [userId, planId, session.subscription || session.id, session.customer || '']
      );
    }
  } else if (event.type === 'customer.subscription.deleted') {
    const sub = event.data.object;
    await query(
      `UPDATE subscriptions SET plan_id = 'free', status = 'canceled', updated_at = NOW()
       WHERE gateway_subscription_id = $1`,
      [sub.id]
    );
  }

  res.json({ received: true });
}

export default router;
