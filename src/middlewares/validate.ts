import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { ApiError } from '../utils/ApiError';

type Source = 'body' | 'query' | 'params';

/**
 * Validates and replaces req[source] with the parsed (coerced, stripped) value.
 * Parsed query values are stored on res.locals.query because req.query is a getter.
 */
export const validate =
  (schema: ZodType, source: Source = 'body') =>
  (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      return next(ApiError.badRequest(details[0]?.message ?? 'Invalid request', details, 'VALIDATION_ERROR'));
    }
    if (source === 'query') res.locals.query = result.data;
    else (req as unknown as Record<Source, unknown>)[source] = result.data;
    next();
  };
