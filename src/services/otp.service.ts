import { OTP, type OtpPurpose } from '../config/constants';
import { OtpModel } from '../models';
import { ApiError } from '../utils/ApiError';
import { generateOtp, hashOtp, safeEqualHex } from '../utils/crypto';
import { emailService } from './email.service';
import { env } from '../config/env';

export interface IssuedOtp {
  expiresAt: Date;
  resendAvailableAt: Date;
  /** Only populated in explicit dev mode (DEV_OTP_IN_RESPONSE=true, no SMTP, not production). */
  devOtp?: string;
}

export const otpService = {
  /**
   * Issues a fresh OTP (replacing any previous one) and emails it.
   * Enforces the resend cooldown unless `force` is set (e.g. first issue after registration).
   */
  async issue(email: string, name: string, purpose: OtpPurpose, opts: { enforceCooldown?: boolean } = {}): Promise<IssuedOtp> {
    const now = Date.now();
    const existing = await OtpModel.findOne({ email, purpose });
    if (opts.enforceCooldown && existing) {
      const availableAt = existing.lastSentAt.getTime() + OTP.RESEND_COOLDOWN_MS;
      if (availableAt > now) {
        const seconds = Math.ceil((availableAt - now) / 1000);
        throw ApiError.tooMany(`Please wait ${seconds}s before requesting a new code`, { retryAfterSeconds: seconds });
      }
    }

    const otp = generateOtp(OTP.LENGTH);
    const expiresAt = new Date(now + OTP.TTL_MS);
    await OtpModel.findOneAndUpdate(
      { email, purpose },
      { $set: { otpHash: hashOtp(otp, email, purpose), expiresAt, attempts: 0, lastSentAt: new Date(now) } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    await emailService.sendOtp(email, name, otp, purpose);

    return {
      expiresAt,
      resendAvailableAt: new Date(now + OTP.RESEND_COOLDOWN_MS),
      devOtp: env.exposeDevOtp ? otp : undefined,
    };
  },

  /** Verifies and consumes an OTP. Throws on mismatch, expiry, or too many attempts. */
  async verify(email: string, purpose: OtpPurpose, otp: string): Promise<void> {
    const record = await OtpModel.findOne({ email, purpose });
    if (!record) throw ApiError.badRequest('No active code. Please request a new one.', undefined, 'OTP_NOT_FOUND');

    if (record.expiresAt.getTime() < Date.now()) {
      await record.deleteOne();
      throw ApiError.badRequest('This code has expired. Please request a new one.', undefined, 'OTP_EXPIRED');
    }
    if (record.attempts >= OTP.MAX_ATTEMPTS) {
      throw ApiError.tooMany('Too many incorrect attempts. Please request a new code.');
    }

    if (!safeEqualHex(record.otpHash, hashOtp(otp, email, purpose))) {
      // Atomic increment so parallel guesses cannot bypass the attempt limit.
      const updated = await OtpModel.findOneAndUpdate({ _id: record._id }, { $inc: { attempts: 1 } }, { new: true });
      const left = Math.max(0, OTP.MAX_ATTEMPTS - (updated?.attempts ?? OTP.MAX_ATTEMPTS));
      throw ApiError.badRequest(
        left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many incorrect attempts. Please request a new code.',
        { attemptsLeft: left },
        'OTP_INVALID',
      );
    }

    // Single use: delete atomically so the same OTP cannot be redeemed twice.
    const consumed = await OtpModel.findOneAndDelete({ _id: record._id, otpHash: record.otpHash });
    if (!consumed) throw ApiError.badRequest('This code was already used. Please request a new one.', undefined, 'OTP_USED');
  },
};
