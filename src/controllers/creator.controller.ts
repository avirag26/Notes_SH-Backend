import type { Request, Response } from 'express';
import { dashboardService } from '../services/dashboard.service';
import { noteService } from '../services/note.service';
import { sendSuccess } from '../utils/response';

export const creatorController = {
  async profile(req: Request, res: Response) {
    sendSuccess(res, await dashboardService.creatorProfile(req.params.id));
  },

  async notes(req: Request, res: Response) {
    const q = res.locals.query;
    // Reuse the public listing with a creator filter; only published notes are returned.
    const { items, meta } = await noteService.listByCreator(req.params.id, q);
    sendSuccess(res, { notes: items }, { meta });
  },

  async earnings(req: Request, res: Response) {
    sendSuccess(res, await dashboardService.creatorEarnings(req.params.id, req.user?.id));
  },
};
