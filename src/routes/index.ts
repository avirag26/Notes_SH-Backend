import { Router } from 'express';
import authRoutes from './auth.routes';
import noteRoutes from './note.routes';
import paymentRoutes from './payment.routes';
import { creatorController } from '../controllers/creator.controller';
import { dashboardController } from '../controllers/dashboard.controller';
import { userController } from '../controllers/user.controller';
import { optionalAuth, requireAuth, requireFileAuth } from '../middlewares/auth';
import { avatarUpload } from '../middlewares/upload';
import { validate } from '../middlewares/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { idParam, paginationQuery } from '../validators/common';
import { changePasswordSchema, updateProfileSchema } from '../validators/auth.validator';
import { z } from 'zod';

const router = Router();

router.get('/health', (_req, res) => res.json({ success: true, data: { status: 'ok', time: new Date().toISOString() } }));

router.use('/auth', authRoutes);
router.use('/notes', noteRoutes);
router.use('/payments', paymentRoutes);

// Creators (public profiles)
const creators = Router();
creators.get('/:id', validate(idParam, 'params'), asyncHandler(creatorController.profile));
creators.get('/:id/notes', validate(idParam, 'params'), validate(paginationQuery, 'query'), asyncHandler(creatorController.notes));
creators.get('/:id/earnings', validate(idParam, 'params'), optionalAuth, asyncHandler(creatorController.earnings));
router.use('/creators', creators);

// Dashboard
const dashboard = Router();
dashboard.get('/community', asyncHandler(dashboardController.community));
dashboard.get('/overview', requireAuth, asyncHandler(dashboardController.overview));
dashboard.get('/earnings', requireAuth, asyncHandler(dashboardController.earnings));
dashboard.get('/activity', requireAuth, asyncHandler(dashboardController.activity));
router.use('/dashboard', dashboard);

// Users / profile
const users = Router();
const avatarParam = z.object({ file: z.string().regex(/^[A-Za-z0-9-]+\.(png|jpe?g|webp)$/i, 'Invalid file') });
users.get('/avatars/:file', validate(avatarParam, 'params'), asyncHandler(userController.avatar));
users.get('/profile', requireAuth, asyncHandler(userController.getProfile));
users.put('/profile', requireFileAuth, avatarUpload.single('avatar'), validate(updateProfileSchema), asyncHandler(userController.updateProfile));
users.delete('/profile/avatar', requireAuth, asyncHandler(userController.removeAvatar));
users.put('/change-password', requireAuth, validate(changePasswordSchema), asyncHandler(userController.changePassword));
router.use('/users', users);

export default router;
