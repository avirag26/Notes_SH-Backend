import type { Request, Response } from 'express';
import { authService } from '../services/auth.service';
import { clearAuthCookies, FILE_TOKEN_TTL_SECONDS, REFRESH_COOKIE, setAuthCookies, signFileToken, verifyRefreshToken } from '../services/token.service';
import { UserModel } from '../models';
import { sendSuccess } from '../utils/response';
import { ApiError } from '../utils/ApiError';
import { env } from '../config/env';
import type { IssuedOtp } from '../services/otp.service';

function otpPayload(email: string, otp: IssuedOtp | null) {
  return {
    email,
    expiresInSeconds: 300,
    resendAvailableAt: otp?.resendAvailableAt,
    devMode: env.devEmailMode,
    // Present only with DEV_OTP_IN_RESPONSE=true in non-production without SMTP.
    devOtp: otp?.devOtp,
  };
}

export const authController = {
  async register(req: Request, res: Response) {
    const { email, otp } = await authService.register(req.body);
    sendSuccess(res, otpPayload(email, otp), {
      status: 201,
      message: env.devEmailMode
        ? 'Account created. Development mode: the verification code was printed to the backend console.'
        : 'Account created. We sent a 6-digit verification code to your email.',
    });
  },

  async verifyOtp(req: Request, res: Response) {
    const { user, tokens } = await authService.verifyEmail(req.body.email, req.body.otp);
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
    sendSuccess(res, { user: user.toJSON() }, { message: 'Email verified. Welcome aboard!' });
  },

  async resendOtp(req: Request, res: Response) {
    const otp = await authService.resendOtp(req.body.email, req.body.purpose);
    sendSuccess(res, otpPayload(req.body.email, otp), { message: 'If an account exists for this email, a new code has been sent.' });
  },

  async login(req: Request, res: Response) {
    const { user, tokens } = await authService.login(req.body.email, req.body.password);
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
    sendSuccess(res, { user: user.toJSON() }, { message: `Welcome back, ${user.name.split(' ')[0]}!` });
  },

  async refresh(req: Request, res: Response) {
    const tokens = await authService.refresh(req.cookies?.[REFRESH_COOKIE]);
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
    sendSuccess(res, { refreshed: true });
  },

  async logout(req: Request, res: Response) {
    // Revoke refresh tokens if we can identify the user (access token may already be expired).
    let userId = req.user?.id;
    if (!userId && req.cookies?.[REFRESH_COOKIE]) {
      try {
        userId = verifyRefreshToken(req.cookies[REFRESH_COOKIE]).sub;
      } catch {
        /* ignore invalid token */
      }
    }
    await authService.logout(userId);
    clearAuthCookies(res);
    sendSuccess(res, null, { message: 'Signed out' });
  },

  async forgotPassword(req: Request, res: Response) {
    const otp = await authService.forgotPassword(req.body.email);
    sendSuccess(res, otpPayload(req.body.email, otp), {
      message: 'If an account exists for this email, a password reset code has been sent.',
    });
  },

  async resetPassword(req: Request, res: Response) {
    await authService.resetPassword(req.body.email, req.body.otp, req.body.password);
    clearAuthCookies(res);
    sendSuccess(res, null, { message: 'Password updated. Please sign in with your new password.' });
  },

  /** Short-lived token for direct file uploads/downloads to the API host. */
  fileToken(req: Request, res: Response) {
    sendSuccess(res, { token: signFileToken(req.user!.id), expiresIn: FILE_TOKEN_TTL_SECONDS });
  },

  async me(req: Request, res: Response) {
    const user = await UserModel.findById(req.user!.id);
    if (!user) throw ApiError.unauthorized();
    sendSuccess(res, { user: user.toJSON() });
  },
};
