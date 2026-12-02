import path from 'path';
import multer from 'multer';
import type { Request } from 'express';
import { UPLOAD } from '../config/constants';
import { ApiError } from '../utils/ApiError';

export function extensionOf(filename: string): string {
  return path.extname(filename).slice(1).toLowerCase();
}

function makeFilter(allowed: Record<string, string[]>, label: string) {
  return (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const ext = extensionOf(file.originalname);
    const mimes = allowed[ext];
    if (!mimes) {
      return cb(ApiError.badRequest(`Unsupported file type ".${ext || '?'}". Allowed: ${Object.keys(allowed).join(', ').toUpperCase()}`, undefined, 'INVALID_FILE_TYPE'));
    }
    if (!mimes.includes(file.mimetype)) {
      return cb(ApiError.badRequest(`The ${label} content type does not match its .${ext} extension`, undefined, 'INVALID_FILE_TYPE'));
    }
    cb(null, true);
  };
}

// Files are buffered in memory (max 20 MB) and then written to GridFS by the services.
export const noteUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD.MAX_FILE_SIZE, files: 1, fields: 20 },
  fileFilter: makeFilter(UPLOAD.ALLOWED, 'file'),
});

export const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD.MAX_AVATAR_SIZE, files: 1 },
  fileFilter: makeFilter(UPLOAD.AVATAR_ALLOWED, 'image'),
});
