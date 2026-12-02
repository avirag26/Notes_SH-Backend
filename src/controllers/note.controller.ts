import type { Request, Response } from 'express';
import { storageService } from '../services/storage.service';
import { noteService } from '../services/note.service';
import { sendSuccess } from '../utils/response';
import { ApiError } from '../utils/ApiError';

function contentDisposition(type: 'inline' | 'attachment', fileName: string) {
  const ascii = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

async function streamFile(req: Request, res: Response, mode: 'download' | 'preview') {
  const { storageKey, fileName, mimeType } = await noteService.resolveFile(req.params.id, req.user!, mode);
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Disposition', contentDisposition(mode === 'preview' ? 'inline' : 'attachment', fileName));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  // Only inert types are ever served (canonical MIME + nosniff), so no HTML/script can execute.
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  storageService
    .open('notes', storageKey)
    .on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    })
    .pipe(res);
}

export const noteController = {
  async create(req: Request, res: Response) {
    if (!req.file) throw ApiError.badRequest('Please attach a file to upload', [{ field: 'file', message: 'File is required' }], 'FILE_REQUIRED');
    const note = await noteService.create(req.user!.id, req.body, req.file);
    sendSuccess(res, { note }, { status: 201, message: 'Note uploaded successfully' });
  },

  async list(_req: Request, res: Response) {
    const { items, meta } = await noteService.list(res.locals.query);
    sendSuccess(res, { notes: items }, { meta });
  },

  async filters(_req: Request, res: Response) {
    sendSuccess(res, await noteService.filterOptions());
  },

  async getById(req: Request, res: Response) {
    sendSuccess(res, await noteService.getById(req.params.id, req.user));
  },

  async update(req: Request, res: Response) {
    const note = await noteService.update(req.params.id, req.user!.id, req.body, req.file);
    sendSuccess(res, { note }, { message: 'Note updated' });
  },

  async remove(req: Request, res: Response) {
    await noteService.remove(req.params.id, req.user!.id);
    sendSuccess(res, null, { message: 'Note deleted' });
  },

  async myUploads(req: Request, res: Response) {
    const { items, meta } = await noteService.myUploads(req.user!.id, res.locals.query);
    sendSuccess(res, { notes: items }, { meta });
  },

  download: (req: Request, res: Response) => streamFile(req, res, 'download'),
  preview: (req: Request, res: Response) => streamFile(req, res, 'preview'),
};
