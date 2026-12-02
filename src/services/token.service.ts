import jwt, { type SignOptions } from 'jsonwebtoken';
import type { CookieOptions, Response } from 'express';
import { env } from '../config/env';
import type { AccessTokenPayload, RefreshTokenPayload } from '../types';

export const ACCESS_COOKIE = 'cn_access';
export const REFRESH_COOKIE = 'cn_refresh';

const ACCESS_MAX_AGE = 15 * 60 * 1000;
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export function signAccessToken(userId: string, role: string): string {
  const payload: AccessTokenPayload = { sub: userId, role, type: 'access' };
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'] });
}

export function signRefreshToken(userId: string, tokenVersion: number): string {
  const payload: RefreshTokenPayload = { sub: userId, ver: tokenVersion, type: 'refresh' };
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'] });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const payload = jwt.verify(token, env.JWT_SECRET) as AccessTokenPayload;
  if (payload.type !== 'access') throw new Error('Wrong token type');
  return payload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const payload = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
  if (payload.type !== 'refresh') throw new Error('Wrong token type');
  return payload;
}

/**
 * Short-lived (5 min) bearer token that only works on file routes (upload, download, preview,
 * avatar upload). The frontend proxies normal API calls through its own domain so auth cookies stay
 * first-party, but large files go straight to the API server; this token authenticates those calls
 * without exposing the long-lived cookie tokens to JavaScript.
 */
export const FILE_TOKEN_TTL_SECONDS = 300;

export function signFileToken(userId: string): string {
  return jwt.sign({ sub: userId, type: 'file' }, env.JWT_SECRET, { expiresIn: FILE_TOKEN_TTL_SECONDS });
}

/** Verifies an access token or, when allowed, a file token. */
export function verifyBearer(token: string, allowFileToken: boolean): { sub: string } {
  const payload = jwt.verify(token, env.JWT_SECRET) as { sub: string; type: string };
  if (payload.type === 'access' || (allowFileToken && payload.type === 'file')) return payload;
  throw new Error('Wrong token type');
}

function baseCookie(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE || env.COOKIE_SAMESITE === 'none',
    sameSite: env.COOKIE_SAMESITE,
    path: '/',
  };
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  res.cookie(ACCESS_COOKIE, accessToken, { ...baseCookie(), maxAge: ACCESS_MAX_AGE });
  // Refresh cookie is scoped to the auth routes only.
  res.cookie(REFRESH_COOKIE, refreshToken, { ...baseCookie(), path: '/api/auth', maxAge: REFRESH_MAX_AGE });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...baseCookie() });
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie(), path: '/api/auth' });
}
