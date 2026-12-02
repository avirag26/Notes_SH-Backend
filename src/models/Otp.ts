import { Schema, model, type InferSchemaType } from 'mongoose';
import { OTP_PURPOSES } from '../config/constants';

const otpSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    purpose: { type: String, enum: OTP_PURPOSES, required: true },
    otpHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// One active OTP per email + purpose.
otpSchema.index({ email: 1, purpose: 1 }, { unique: true });
// Let MongoDB purge stale OTPs (10 minutes after expiry).
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 600 });

export type Otp = InferSchemaType<typeof otpSchema>;
export const OtpModel = model('Otp', otpSchema);
