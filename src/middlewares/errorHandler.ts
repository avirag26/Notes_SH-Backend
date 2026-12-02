import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { ApiError } from '../utils/ApiError';
import { logger } from '../utils/logger';
import { env } from '../config/env';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl.split('?')[0]} not found`));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  let error: ApiError;

  if (err instanceof ApiError) {
    error = err;
  } else if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large. Maximum size is 20 MB.' : err.message;
    error = new ApiError(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, message, err.code);
  } else if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    error = ApiError.badRequest(details[0]?.message ?? 'Validation failed', details, 'VALIDATION_ERROR');
  } else if (err instanceof mongoose.Error.CastError) {
    error = ApiError.badRequest(`Invalid ${err.path}`);
  } else if (typeof err === 'object' && err && (err as { code?: number }).code === 11000) {
    error = ApiError.conflict('A record with these details already exists', 'DUPLICATE');
  } else if (typeof err === 'object' && err && (err as { type?: string }).type === 'entity.parse.failed') {
    error = ApiError.badRequest('Malformed JSON body');
  } else {
    // Unknown errors: log the stack server-side, return a generic message.
    logger.error(`Unhandled error on ${req.method} ${req.originalUrl.split('?')[0]}`, {
      message: (err as Error)?.message,
      stack: env.isProd ? undefined : (err as Error)?.stack,
    });
    error = new ApiError(500, 'Something went wrong. Please try again.', 'INTERNAL_ERROR');
  }

  res.status(error.statusCode).json({
    success: false,
    error: { code: error.code, message: error.message, details: error.details },
  });
}
