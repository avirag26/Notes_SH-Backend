import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

// Accept common alternative names (SMTP_PASS, SMTP_FROM) for the documented variables.
process.env.SMTP_PASSWORD ||= process.env.SMTP_PASS ?? '';
process.env.EMAIL_FROM ||= process.env.SMTP_FROM ?? '';

const bool = (def: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? def : ['1', 'true', 'yes'].includes(v.toLowerCase())));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/college-notes'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  /** Implicit TLS. Defaults to true for port 465, false otherwise (STARTTLS). */
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? undefined : ['1', 'true', 'yes'].includes(v.toLowerCase()))),
  EMAIL_FROM: z
    .string()
    .optional()
    .transform((v) => v || 'Notes & Chocolates <no-reply@notes.local>'),
  FRONTEND_URL: z.string().default('http://localhost:3000'),
  /** Number of reverse proxies in front of the app (Render = 1; Render behind Vercel rewrites = 2). */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  /** Seed demo data on startup when the database has no users (handy for a first deploy). */
  AUTO_SEED: bool(false),
  COOKIE_SECURE: bool(false),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  DEV_OTP_IN_RESPONSE: bool(false),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(30),
  RATE_LIMIT_GLOBAL_MAX: z.coerce.number().int().positive().default(600),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Print only variable names + messages, never values.
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

const e = parsed.data;

export const env = {
  ...e,
  isProd: e.NODE_ENV === 'production',
  isTest: e.NODE_ENV === 'test',
  smtpConfigured: Boolean(e.SMTP_HOST),
  /** Development OTP mode: no SMTP configured outside production -> emails are printed to the server console. */
  devEmailMode: !e.SMTP_HOST && e.NODE_ENV !== 'production',
  /** Opt-in only, never in production, never when real SMTP is configured. */
  exposeDevOtp: e.DEV_OTP_IN_RESPONSE && e.NODE_ENV !== 'production' && !e.SMTP_HOST,
  frontendOrigins: e.FRONTEND_URL.split(',').map((s) => s.trim()).filter(Boolean),
};

if (env.isProd && !env.smtpConfigured) {
  console.error('SMTP_HOST is required in production (OTP emails cannot be delivered otherwise).');
  process.exit(1);
}
