import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

const handler = (message: string) => ({
  success: false,
  error: { code: 'TOO_MANY_REQUESTS', message },
});

export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.RATE_LIMIT_GLOBAL_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: handler('Too many requests. Please slow down.'),
});

/** Login, registration, OTP and password reset endpoints. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.RATE_LIMIT_AUTH_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: handler('Too many authentication attempts. Please try again in a few minutes.'),
});

export const paymentLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: handler('Too many payment requests. Please wait a moment.'),
});

export const reviewLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: handler('Too many reviews. Please try again later.'),
});

export const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: handler('Upload limit reached. Please try again later.'),
});
