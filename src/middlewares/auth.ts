import type { NextFunction, Request, Response } from 'express';
import { UserModel } from '../models';
import { ACCESS_COOKIE, verifyBearer } from '../services/token.service';
import { ApiError } from '../utils/ApiError';
import type { Role } from '../config/constants';

function extractToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return req.cookies?.[ACCESS_COOKIE];
}

async function resolveUser(req: Request, allowFileToken = false): Promise<boolean> {
  const token = extractToken(req);
  if (!token) return false;
  let payload;
  try {
    payload = verifyBearer(token, allowFileToken);
  } catch {
    throw ApiError.unauthorized('Your session has expired. Please sign in again.', 'TOKEN_EXPIRED');
  }
  const user = await UserModel.findById(payload.sub).select('email name role designation isEmailVerified').lean();
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  if (!user.isEmailVerified) throw ApiError.forbidden('Please verify your email address first', 'EMAIL_NOT_VERIFIED');
  req.user = {
    id: String(user._id),
    email: user.email,
    name: user.name,
    role: user.role,
    designation: user.designation,
  };
  return true;
}

/** Requires a valid access token (HTTP-only cookie or Bearer header). */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    if (!(await resolveUser(req))) throw ApiError.unauthorized();
    next();
  } catch (err) {
    next(err);
  }
}

/** Like requireAuth, but also accepts a short-lived file token (used for direct file transfers). */
export async function requireFileAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    if (!(await resolveUser(req, true))) throw ApiError.unauthorized();
    next();
  } catch (err) {
    next(err);
  }
}

/** Attaches req.user when a valid token is present; anonymous requests continue. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    await resolveUser(req);
  } catch {
    // An expired token on a public route simply means "anonymous".
    req.user = undefined;
  }
  next();
}

/** Role-based access control. Use after requireAuth. */
export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
    next();
  };
