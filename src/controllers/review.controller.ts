import type { Request, Response } from 'express';
import { reviewService } from '../services/review.service';
import { sendSuccess } from '../utils/response';

export const reviewController = {
  async list(req: Request, res: Response) {
    const { meta, ...data } = await reviewService.list(req.params.id, res.locals.query, req.user);
    sendSuccess(res, data, { meta });
  },

  async upsert(req: Request, res: Response) {
    const result = await reviewService.upsert(req.params.id, req.user!, req.body);
    sendSuccess(res, result, { status: result.created ? 201 : 200, message: result.created ? 'Thanks for your review!' : 'Review updated' });
  },

  async removeMine(req: Request, res: Response) {
    const aggregates = await reviewService.removeMine(req.params.id, req.user!);
    sendSuccess(res, { aggregates }, { message: 'Review deleted' });
  },
};
