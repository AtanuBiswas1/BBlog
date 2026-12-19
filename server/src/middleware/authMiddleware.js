import jwt from 'jsonwebtoken';
import { query } from '../db/pool.js';
import { AppError } from '../utils/errors.js';

const ACCESS_SECRET = () => process.env.JWT_ACCESS_SECRET || 'dev_access_secret_change_me';
const REFRESH_SECRET = () => process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret_change_me';

export function signAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, ACCESS_SECRET(), {
    expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m',
  });
}

export function signRefreshToken(user) {
  return jwt.sign({ sub: user.id }, REFRESH_SECRET(), {
    expiresIn: process.env.JWT_REFRESH_EXPIRES || '7d',
  });
}

export function setAuthCookies(res, accessToken, refreshToken) {
  const isProd = process.env.NODE_ENV === 'production';
  const base = {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
  };
  res.cookie('bblog_access', accessToken, { ...base, maxAge: 15 * 60 * 1000 });
  res.cookie('bblog_refresh', refreshToken, { ...base, maxAge: 7 * 24 * 60 * 60 * 1000 });
}

export function clearAuthCookies(res) {
  res.clearCookie('bblog_access');
  res.clearCookie('bblog_refresh');
}

async function fetchUserWithPlan(userId) {
  const { rows } = await query(
    `SELECT u.id, u.name, u.username, u.email, u.avatar_url, u.bio, u.website_url, u.role, u.created_at,
            COALESCE(s.plan_id, 'free') AS plan_id,
            COALESCE(s.status, 'active') AS subscription_status,
            COALESCE(p.ai_credits_monthly, 20) AS ai_credits_monthly
     FROM users u
     LEFT JOIN subscriptions s ON s.user_id = u.id
     LEFT JOIN plans p ON p.id = COALESCE(s.plan_id, 'free')
     WHERE u.id = $1`,
    [userId]
  );
  return rows[0] || null;
}

export async function optionalAuth(req, res, next) {
  try {
    const token =
      req.cookies?.bblog_access ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7)
        : null);

    if (token) {
      try {
        const decoded = jwt.verify(token, ACCESS_SECRET());
        req.user = await fetchUserWithPlan(decoded.sub);
        return next();
      } catch {
        // Fall through to refresh check
      }
    }

    const refreshToken = req.cookies?.bblog_refresh;
    if (refreshToken) {
      try {
        const decoded = jwt.verify(refreshToken, REFRESH_SECRET());
        const user = await fetchUserWithPlan(decoded.sub);
        if (user) {
          const newAccess = signAccessToken(user);
          const newRefresh = signRefreshToken(user);
          setAuthCookies(res, newAccess, newRefresh);
          req.user = user;
        }
      } catch {
        // Invalid refresh token; treat as anonymous
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req, res, next) {
  optionalAuth(req, res, (err) => {
    if (err) return next(err);
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    next();
  });
}

export function requirePro(req, _res, next) {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }
  const isPro =
    req.user.plan_id !== 'free' &&
    ['active', 'trialing'].includes(req.user.subscription_status);
  if (!isPro) {
    return next(new AppError('Pro subscription required for this feature', 403, 'PRO_REQUIRED'));
  }
  next();
}

export function requireAdmin(req, res, next) {
  requireAuth(req, res, (err) => {
    if (err) return next(err);
    if (req.user?.role !== 'admin') {
      return next(new AppError('Admin access required', 403, 'ADMIN_REQUIRED'));
    }
    next();
  });
}
