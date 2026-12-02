import type { Response } from 'express';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
}

/** Success envelope: { success: true, message?, data, meta? }. Errors: see middlewares/errorHandler. */
export function sendSuccess<T>(
  res: Response,
  data: T,
  opts: { status?: number; message?: string; meta?: PaginationMeta } = {},
) {
  return res.status(opts.status ?? 200).json({ success: true, message: opts.message, data, meta: opts.meta });
}

export function buildMeta(page: number, limit: number, total: number): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return { page, limit, total, totalPages, hasNextPage: page < totalPages };
}
