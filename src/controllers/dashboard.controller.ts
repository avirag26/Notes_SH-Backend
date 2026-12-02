import type { Request, Response } from 'express';
import { dashboardService } from '../services/dashboard.service';
import { sendSuccess } from '../utils/response';

export const dashboardController = {
  async overview(req: Request, res: Response) {
    sendSuccess(res, await dashboardService.overview(req.user!.id));
  },
  async earnings(req: Request, res: Response) {
    sendSuccess(res, await dashboardService.earnings(req.user!.id));
  },
  async activity(req: Request, res: Response) {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    sendSuccess(res, { activity: await dashboardService.activity(req.user!.id, limit) });
  },
  async community(_req: Request, res: Response) {
    sendSuccess(res, await dashboardService.communityStats());
  },
};
