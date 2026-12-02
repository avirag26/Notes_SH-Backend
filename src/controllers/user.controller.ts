import type { Request, Response } from 'express';
import { NoteModel, UserModel } from '../models';
import { authService } from '../services/auth.service';
import { dashboardService } from '../services/dashboard.service';
import { setAuthCookies } from '../services/token.service';
import { storageService } from '../services/storage.service';
import { sendSuccess } from '../utils/response';
import { ApiError } from '../utils/ApiError';
import { MIME_BY_EXT } from '../config/constants';
import { extensionOf } from '../middlewares/upload';

const AVATAR_PREFIX = '/api/users/avatars/';

/** '/api/users/avatars/<key>.<ext>' -> '<key>' */
const avatarKey = (url?: string | null) => (url?.startsWith(AVATAR_PREFIX) ? url.slice(AVATAR_PREFIX.length).split('.')[0] : null);

export const userController = {
  async getProfile(req: Request, res: Response) {
    const user = await UserModel.findById(req.user!.id);
    if (!user) throw ApiError.notFound('User not found');
    const overview = await dashboardService.overview(req.user!.id);
    sendSuccess(res, { user: user.toJSON(), stats: overview.stats });
  },

  async updateProfile(req: Request, res: Response) {
    const user = await UserModel.findById(req.user!.id);
    if (!user) throw ApiError.notFound('User not found');
    const updates: Record<string, unknown> = { ...req.body };
    // Designation-specific fields only apply to the matching designation.
    if (user.designation === 'student') {
      delete updates.position;
      delete updates.teachingExperience;
    } else {
      delete updates.course;
      delete updates.academicYear;
      delete updates.admissionYear;
    }

    const oldKey = avatarKey(user.profileImage);
    let newKey: string | null = null;
    if (req.file) {
      const ext = extensionOf(req.file.originalname);
      newKey = await storageService.save('avatars', req.file.buffer, req.file.originalname, MIME_BY_EXT[ext]);
      updates.profileImage = `${AVATAR_PREFIX}${newKey}.${ext === 'jpeg' ? 'jpg' : ext}`;
    }
    user.set(updates);
    try {
      await user.save();
    } catch (err) {
      await storageService.remove('avatars', newKey);
      throw err;
    }
    if (newKey && oldKey) await storageService.remove('avatars', oldKey);

    // Keep the denormalised creator snapshot on notes in sync.
    if (updates.name) await NoteModel.updateMany({ uploadedBy: user._id }, { $set: { creatorName: user.name } });

    sendSuccess(res, { user: user.toJSON() }, { message: 'Profile updated' });
  },

  async removeAvatar(req: Request, res: Response) {
    const user = await UserModel.findById(req.user!.id);
    if (!user) throw ApiError.notFound('User not found');
    await storageService.remove('avatars', avatarKey(user.profileImage));
    user.profileImage = '';
    await user.save();
    sendSuccess(res, { user: user.toJSON() }, { message: 'Profile picture removed' });
  },

  async changePassword(req: Request, res: Response) {
    const tokens = await authService.changePassword(req.user!.id, req.body.currentPassword, req.body.newPassword);
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
    sendSuccess(res, null, { message: 'Password changed. Other sessions have been signed out.' });
  },

  /** Avatars are public profile images; served with a safe, canonical content type. */
  async avatar(req: Request, res: Response) {
    const [key, ext] = req.params.file.split('.');
    const mime = MIME_BY_EXT[ext?.toLowerCase()];
    if (!mime || !mime.startsWith('image/') || !(await storageService.exists('avatars', key))) throw ApiError.notFound('Image not found');
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    storageService
      .open('avatars', key)
      .on('error', () => (res.headersSent ? res.destroy() : res.status(404).end()))
      .pipe(res);
  },
};
