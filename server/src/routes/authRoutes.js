import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { asyncHandler, AppError, sendSuccess } from '../utils/errors.js';
import { validateBody } from '../middleware/validate.js';
import {
  requireAuth,
  optionalAuth,
  signAccessToken,
  signRefreshToken,
  setAuthCookies,
  clearAuthCookies,
} from '../middleware/authMiddleware.js';
import { getMonthlyAiUsage } from '../middleware/quotaMiddleware.js';
import { slugify } from '../utils/text.js';
import { sendWelcomeEmail, sendPasswordResetEmail } from '../services/mailService.js';

const router = express.Router();

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  username: z.string().min(3).max(50).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const updateProfileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  bio: z.string().max(400).optional(),
  website_url: z.string().max(250).optional(),
  avatar_url: z.string().max(500).optional(),
});

const changePasswordSchema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(6).max(100),
});

router.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password, username } = req.body;
    const normalizedEmail = email.toLowerCase().trim();
    const baseUsername = slugify(username || normalizedEmail.split('@')[0]) || 'user';
    const finalUsername = `${baseUsername}-${Math.floor(100 + Math.random() * 900)}`;

    const existing = await query(`SELECT id FROM users WHERE email = $1`, [normalizedEmail]);
    if (existing.rows.length > 0) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await withTransaction(async (client) => {
      const { rows: [created] } = await client.query(
        `INSERT INTO users (name, username, email, password_hash)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, username, email, avatar_url, bio, website_url, role, created_at`,
        [name.trim(), finalUsername, normalizedEmail, passwordHash]
      );
      await client.query(
        `INSERT INTO subscriptions (user_id, plan_id, gateway, status)
         VALUES ($1, 'free', 'demo', 'active')`,
        [created.id]
      );
      return created;
    });

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    setAuthCookies(res, accessToken, refreshToken);

    sendWelcomeEmail(user).catch(() => {});

    sendSuccess(
      res,
      {
        user: {
          ...user,
          plan_id: 'free',
          subscription_status: 'active',
          ai_credits_monthly: 20,
          ai_credits_used: 0,
        },
      },
      'Account created',
      201
    );
  })
);

router.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const { rows } = await query(
      `SELECT u.*, COALESCE(s.plan_id, 'free') AS plan_id,
              COALESCE(s.status, 'active') AS subscription_status,
              COALESCE(p.ai_credits_monthly, 20) AS ai_credits_monthly
       FROM users u
       LEFT JOIN subscriptions s ON s.user_id = u.id
       LEFT JOIN plans p ON p.id = COALESCE(s.plan_id, 'free')
       WHERE u.email = $1`,
      [email.toLowerCase().trim()]
    );

    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    setAuthCookies(res, accessToken, refreshToken);

    const aiUsed = await getMonthlyAiUsage(user.id);
    const { password_hash: _, ...safeUser } = user;

    sendSuccess(res, { user: { ...safeUser, ai_credits_used: aiUsed } }, 'Logged in');
  })
);

router.post('/logout', (_req, res) => {
  clearAuthCookies(res);
  sendSuccess(res, null, 'Logged out');
});

router.get(
  '/me',
  optionalAuth,
  asyncHandler(async (req, res) => {
    if (!req.user) {
      return sendSuccess(res, { user: null }, 'Not authenticated');
    }
    const aiUsed = await getMonthlyAiUsage(req.user.id);
    sendSuccess(res, { user: { ...req.user, ai_credits_used: aiUsed } });
  })
);

router.patch(
  '/me',
  requireAuth,
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const { name, bio, website_url, avatar_url } = req.body;
    const { rows: [updated] } = await query(
      `UPDATE users SET
         name = COALESCE($1, name),
         bio = COALESCE($2, bio),
         website_url = COALESCE($3, website_url),
         avatar_url = COALESCE($4, avatar_url),
         updated_at = NOW()
       WHERE id = $5
       RETURNING id, name, username, email, avatar_url, bio, website_url, role, created_at`,
      [name ?? null, bio ?? null, website_url ?? null, avatar_url ?? null, req.user.id]
    );
    sendSuccess(res, { user: { ...req.user, ...updated } }, 'Profile updated');
  })
);

router.post(
  '/change-password',
  requireAuth,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { current_password, new_password } = req.body;
    const { rows: [userRow] } = await query(
      `SELECT id, password_hash FROM users WHERE id = $1`,
      [req.user.id]
    );
    if (!userRow || !(await bcrypt.compare(current_password, userRow.password_hash))) {
      throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
    }
    const newHash = await bcrypt.hash(new_password, 10);
    await query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [
      newHash,
      req.user.id,
    ]);
    sendSuccess(res, { updated: true }, 'Password changed successfully');
  })
);

router.post(
  '/forgot-password',
  validateBody(z.object({ email: z.string().email() })),
  asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase().trim();
    const { rows: [user] } = await query(`SELECT id, name, email FROM users WHERE email = $1`, [email]);

    if (!user) {
      // Do not leak whether email exists
      return sendSuccess(res, { sent: true }, 'If an account exists, a reset link has been sent.');
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await query(
      `INSERT INTO password_resets (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
      [user.id, tokenHash]
    );

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const resetUrl = `${clientUrl}/reset-password?token=${rawToken}`;
    const mailInfo = await sendPasswordResetEmail(user, resetUrl);

    sendSuccess(
      res,
      {
        sent: true,
        ...(process.env.NODE_ENV !== 'production' && !mailInfo.smtpConfigured
          ? { dev_reset_url: resetUrl }
          : {}),
      },
      'If an account exists, a reset link has been sent.'
    );
  })
);

router.post(
  '/reset-password',
  validateBody(z.object({ token: z.string().min(10), new_password: z.string().min(6).max(100) })),
  asyncHandler(async (req, res) => {
    const tokenHash = crypto.createHash('sha256').update(req.body.token).digest('hex');
    const { rows: [resetRow] } = await query(
      `SELECT * FROM password_resets
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()`,
      [tokenHash]
    );

    if (!resetRow) {
      throw new AppError('Reset link is invalid or has expired', 400, 'INVALID_RESET_TOKEN');
    }

    const newHash = await bcrypt.hash(req.body.new_password, 10);
    await withTransaction(async (client) => {
      await client.query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [
        newHash,
        resetRow.user_id,
      ]);
      await client.query(`UPDATE password_resets SET used_at = NOW() WHERE id = $1`, [resetRow.id]);
    });

    sendSuccess(res, { reset: true }, 'Password has been reset. You can now sign in.');
  })
);

// ---- OAUTH 2.0 (Google & GitHub) ----
async function upsertOAuthUser({ provider, oauthId, email, name, avatarUrl }) {
  const normalizedEmail = email.toLowerCase().trim();
  const { rows: [existing] } = await query(`SELECT * FROM users WHERE email = $1`, [normalizedEmail]);
  if (existing) {
    await query(
      `UPDATE users SET oauth_provider = $1, oauth_id = $2, avatar_url = COALESCE(NULLIF(avatar_url, ''), $3), updated_at = NOW()
       WHERE id = $4`,
      [provider, oauthId, avatarUrl || '', existing.id]
    );
    return existing;
  }

  const baseUsername = slugify(normalizedEmail.split('@')[0]) || 'user';
  const username = `${baseUsername}-${Math.floor(100 + Math.random() * 900)}`;
  const randomPassHash = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);

  return withTransaction(async (client) => {
    const { rows: [created] } = await client.query(
      `INSERT INTO users (name, username, email, password_hash, avatar_url, oauth_provider, oauth_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [name || baseUsername, username, normalizedEmail, randomPassHash, avatarUrl || '', provider, oauthId]
    );
    await client.query(
      `INSERT INTO subscriptions (user_id, plan_id, gateway, status) VALUES ($1, 'free', 'demo', 'active')`,
      [created.id]
    );
    return created;
  });
}

router.get('/oauth/status', (_req, res) => {
  sendSuccess(res, {
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    github: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
  });
});

router.get('/oauth/google', (_req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    return res.redirect(`${clientUrl}/login?oauth_error=google_not_configured`);
  }
  const serverUrl = process.env.SERVER_URL || 'http://localhost:5000';
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: `${serverUrl}/api/auth/oauth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

router.get(
  '/oauth/google/callback',
  asyncHandler(async (req, res) => {
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const serverUrl = process.env.SERVER_URL || 'http://localhost:5000';
    const code = req.query.code;
    if (!code) return res.redirect(`${clientUrl}/login?oauth_error=missing_code`);

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${serverUrl}/api/auth/oauth/google/callback`,
        grant_type: 'authorization_code',
      }),
    });
    const tokens = await tokenRes.json();
    if (!tokens.access_token) return res.redirect(`${clientUrl}/login?oauth_error=token_failed`);

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const profile = await profileRes.json();
    if (!profile.email) return res.redirect(`${clientUrl}/login?oauth_error=no_email`);

    const user = await upsertOAuthUser({
      provider: 'google',
      oauthId: String(profile.id),
      email: profile.email,
      name: profile.name,
      avatarUrl: profile.picture,
    });
    setAuthCookies(res, signAccessToken(user), signRefreshToken(user));
    res.redirect(clientUrl);
  })
);

router.get('/oauth/github', (_req, res) => {
  if (!process.env.GITHUB_CLIENT_ID || !process.env.GITHUB_CLIENT_SECRET) {
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    return res.redirect(`${clientUrl}/login?oauth_error=github_not_configured`);
  }
  const serverUrl = process.env.SERVER_URL || 'http://localhost:5000';
  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID,
    redirect_uri: `${serverUrl}/api/auth/oauth/github/callback`,
    scope: 'user:email',
  });
  res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
});

router.get(
  '/oauth/github/callback',
  asyncHandler(async (req, res) => {
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const code = req.query.code;
    if (!code) return res.redirect(`${clientUrl}/login?oauth_error=missing_code`);

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code: String(code),
      }),
    });
    const tokens = await tokenRes.json();
    if (!tokens.access_token) return res.redirect(`${clientUrl}/login?oauth_error=token_failed`);

    const [userRes, emailsRes] = await Promise.all([
      fetch('https://api.github.com/user', { headers: { Authorization: `Bearer ${tokens.access_token}` } }),
      fetch('https://api.github.com/user/emails', { headers: { Authorization: `Bearer ${tokens.access_token}` } }),
    ]);
    const ghUser = await userRes.json();
    const ghEmails = await emailsRes.json();
    const primaryEmail = Array.isArray(ghEmails)
      ? (ghEmails.find((e) => e.primary && e.verified) || ghEmails[0])?.email
      : ghUser.email;

    if (!primaryEmail) return res.redirect(`${clientUrl}/login?oauth_error=no_email`);

    const user = await upsertOAuthUser({
      provider: 'github',
      oauthId: String(ghUser.id),
      email: primaryEmail,
      name: ghUser.name || ghUser.login,
      avatarUrl: ghUser.avatar_url,
    });
    setAuthCookies(res, signAccessToken(user), signRefreshToken(user));
    res.redirect(clientUrl);
  })
);

router.get(
  '/users/:username',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const { username } = req.params;
    const { rows: [author] } = await query(
      `SELECT u.id, u.name, u.username, u.avatar_url, u.bio, u.website_url, u.created_at,
              COALESCE(s.plan_id, 'free') AS plan_id,
              (SELECT COUNT(*)::int FROM user_follows WHERE following_id = u.id) AS followers_count,
              (SELECT COUNT(*)::int FROM user_follows WHERE follower_id = u.id) AS following_count,
              (SELECT COUNT(*)::int FROM posts WHERE author_id = u.id AND status = 'published') AS posts_count
       FROM users u
       LEFT JOIN subscriptions s ON s.user_id = u.id
       WHERE u.username = $1`,
      [username]
    );
    if (!author) throw new AppError('Author not found', 404, 'NOT_FOUND');

    let isFollowing = false;
    if (req.user) {
      const { rows } = await query(
        `SELECT 1 FROM user_follows WHERE follower_id = $1 AND following_id = $2`,
        [req.user.id, author.id]
      );
      isFollowing = rows.length > 0;
    }

    const { rows: posts } = await query(
      `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image_url, p.is_premium,
              p.reading_time_mins, p.views_count, p.likes_count, p.comments_count, p.published_at,
              COALESCE(ARRAY_AGG(t.name) FILTER (WHERE t.name IS NOT NULL), '{}') AS tags
       FROM posts p
       LEFT JOIN post_tags pt ON pt.post_id = p.id
       LEFT JOIN tags t ON t.id = pt.tag_id
       WHERE p.author_id = $1 AND p.status = 'published'
       GROUP BY p.id
       ORDER BY p.published_at DESC`,
      [author.id]
    );

    sendSuccess(res, { author: { ...author, is_following: isFollowing }, posts });
  })
);

router.post(
  '/users/:id/follow',
  requireAuth,
  asyncHandler(async (req, res) => {
    const targetId = req.params.id;
    if (targetId === req.user.id) {
      throw new AppError('You cannot follow yourself', 400, 'BAD_REQUEST');
    }
    const { rows: existing } = await query(
      `SELECT 1 FROM user_follows WHERE follower_id = $1 AND following_id = $2`,
      [req.user.id, targetId]
    );
    if (existing.length > 0) {
      await query(
        `DELETE FROM user_follows WHERE follower_id = $1 AND following_id = $2`,
        [req.user.id, targetId]
      );
      return sendSuccess(res, { following: false }, 'Unfollowed');
    }
    await query(
      `INSERT INTO user_follows (follower_id, following_id) VALUES ($1, $2)`,
      [req.user.id, targetId]
    );
    sendSuccess(res, { following: true }, 'Followed');
  })
);

export default router;
