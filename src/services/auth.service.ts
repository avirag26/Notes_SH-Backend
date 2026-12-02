import bcrypt from 'bcryptjs';
import { UserModel, type UserDocument } from '../models';
import { ApiError } from '../utils/ApiError';
import { otpService } from './otp.service';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from './token.service';
import type { RegisterInput } from '../validators/auth.validator';
import { logger } from '../utils/logger';
import { env } from '../config/env';

const BCRYPT_ROUNDS = 12;
// Compared against for unknown emails so login timing does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-real-password', BCRYPT_ROUNDS);

export function hashPassword(plain: string) {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

function issueTokens(user: { _id: unknown; role: string }, tokenVersion: number) {
  const id = String(user._id);
  return { accessToken: signAccessToken(id, user.role), refreshToken: signRefreshToken(id, tokenVersion) };
}

export const authService = {
  async register(input: RegisterInput) {
    const existing = await UserModel.findOne({ email: input.email }).select('isEmailVerified name');
    if (existing?.isEmailVerified) throw ApiError.conflict('An account with this email already exists', 'EMAIL_TAKEN');

    const common = {
      name: input.name,
      password: await hashPassword(input.password),
      designation: input.designation,
      college: input.college,
      department: input.department,
    };
    const specific =
      input.designation === 'student'
        ? { course: input.course, academicYear: input.academicYear, admissionYear: input.admissionYear, position: undefined, teachingExperience: undefined }
        : { position: input.position, teachingExperience: input.teachingExperience, course: undefined, academicYear: undefined, admissionYear: undefined };

    // An unverified account can be re-registered (e.g. typo in a field, lost OTP).
    let user: UserDocument;
    if (existing) {
      existing.set({ ...common, ...specific });
      user = await existing.save();
    } else {
      user = await UserModel.create({ email: input.email, ...common, ...specific });
    }

    const otp = await otpService.issue(user.email, user.name, 'verify-email');
    logger.info('User registered, verification code issued', { userId: String(user._id) });
    return { email: user.email, otp };
  },

  async verifyEmail(email: string, otp: string) {
    const user = await UserModel.findOne({ email }).select('+tokenVersion');
    if (!user) throw ApiError.badRequest('No account found for this email', undefined, 'OTP_NOT_FOUND');
    if (user.isEmailVerified) throw ApiError.conflict('This email is already verified. Please sign in.', 'ALREADY_VERIFIED');

    await otpService.verify(email, 'verify-email', otp);
    user.isEmailVerified = true;
    user.lastLoginAt = new Date();
    await user.save();
    return { user, tokens: issueTokens(user, user.tokenVersion) };
  },

  async resendOtp(email: string, purpose: 'verify-email' | 'reset-password') {
    const user = await UserModel.findOne({ email }).select('name isEmailVerified');
    // Do not reveal whether an email is registered.
    if (!user) return null;
    if (purpose === 'verify-email' && user.isEmailVerified) {
      throw ApiError.conflict('This email is already verified. Please sign in.', 'ALREADY_VERIFIED');
    }
    if (purpose === 'reset-password' && !user.isEmailVerified) return null;
    return otpService.issue(email, user.name, purpose, { enforceCooldown: true });
  },

  async login(email: string, password: string) {
    const user = await UserModel.findOne({ email }).select('+password +tokenVersion');
    const ok = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
    if (!user || !ok) throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');

    if (!user.isEmailVerified) {
      // Help the user finish sign-up: send a fresh code (respecting the cooldown).
      let otp;
      try {
        otp = await otpService.issue(email, user.name, 'verify-email', { enforceCooldown: true });
      } catch {
        otp = undefined;
      }
      throw new ApiError(403, 'Please verify your email to continue. We sent you a new code.', 'EMAIL_NOT_VERIFIED', {
        email,
        devMode: env.devEmailMode,
        devOtp: otp?.devOtp,
      });
    }

    user.lastLoginAt = new Date();
    await user.save();
    return { user, tokens: issueTokens(user, user.tokenVersion) };
  },

  async refresh(refreshToken: string | undefined) {
    if (!refreshToken) throw ApiError.unauthorized('No refresh token');
    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw ApiError.unauthorized('Session expired. Please sign in again.', 'REFRESH_INVALID');
    }
    const user = await UserModel.findById(payload.sub).select('+tokenVersion role isEmailVerified');
    if (!user || !user.isEmailVerified || user.tokenVersion !== payload.ver) {
      throw ApiError.unauthorized('Session expired. Please sign in again.', 'REFRESH_INVALID');
    }
    return issueTokens(user, user.tokenVersion);
  },

  /** Revokes every outstanding refresh token for the user. */
  async logout(userId: string | undefined) {
    if (userId) await UserModel.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
  },

  async forgotPassword(email: string) {
    const user = await UserModel.findOne({ email, isEmailVerified: true }).select('name');
    if (!user) return null; // Same response either way: no account enumeration.
    return otpService.issue(email, user.name, 'reset-password', { enforceCooldown: true });
  },

  async resetPassword(email: string, otp: string, newPassword: string) {
    const user = await UserModel.findOne({ email, isEmailVerified: true });
    if (!user) throw ApiError.badRequest('Invalid or expired code', undefined, 'OTP_INVALID');
    await otpService.verify(email, 'reset-password', otp);
    await UserModel.updateOne({ _id: user._id }, { $set: { password: await hashPassword(newPassword) }, $inc: { tokenVersion: 1 } });
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await UserModel.findById(userId).select('+password +tokenVersion');
    if (!user) throw ApiError.notFound('User not found');
    if (!(await bcrypt.compare(currentPassword, user.password))) {
      throw ApiError.badRequest('Current password is incorrect', [{ field: 'currentPassword', message: 'Current password is incorrect' }], 'INVALID_PASSWORD');
    }
    user.password = await hashPassword(newPassword);
    user.tokenVersion += 1; // sign out other sessions
    await user.save();
    return issueTokens(user, user.tokenVersion);
  },
};
