import crypto from 'crypto';
import { env } from '../config/env';

export function generateOtp(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) out += crypto.randomInt(0, 10).toString();
  return out;
}

/** OTPs live 5 minutes and are attempt-limited, so a peppered HMAC is enough and compares in constant time. */
export function hashOtp(otp: string, email: string, purpose: string): string {
  return crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(`${purpose}:${email.toLowerCase()}:${otp}`)
    .digest('hex');
}

export function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export function randomId(prefix: string, bytes = 5): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(bytes).toString('hex').toUpperCase()}`;
}

export function randomFileName(ext: string): string {
  return `${Date.now()}-${crypto.randomBytes(16).toString('hex')}.${ext}`;
}
