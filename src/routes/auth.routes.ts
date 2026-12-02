import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { optionalAuth, requireAuth } from '../middlewares/auth';
import { authLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendOtpSchema,
  resetPasswordSchema,
  verifyOtpSchema,
} from '../validators/auth.validator';

const router = Router();

router.post('/register', authLimiter, validate(registerSchema), asyncHandler(authController.register));
router.post('/verify-otp', authLimiter, validate(verifyOtpSchema), asyncHandler(authController.verifyOtp));
router.post('/resend-otp', authLimiter, validate(resendOtpSchema), asyncHandler(authController.resendOtp));
router.post('/login', authLimiter, validate(loginSchema), asyncHandler(authController.login));
router.post('/refresh', asyncHandler(authController.refresh));
router.post('/logout', optionalAuth, asyncHandler(authController.logout));
router.post('/forgot-password', authLimiter, validate(forgotPasswordSchema), asyncHandler(authController.forgotPassword));
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), asyncHandler(authController.resetPassword));
router.get('/me', requireAuth, asyncHandler(authController.me));
router.post('/file-token', requireAuth, authController.fileToken);

export default router;
