import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { logger } from '../utils/logger';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Abstraction so SMTP can later be swapped for SES, Resend, SendGrid, etc. */
export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<void>;
}

class SmtpProvider implements EmailProvider {
  readonly name = 'smtp';
  private transporter: Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
    });
  }

  async send(message: EmailMessage) {
    await this.transporter.sendMail({ from: env.EMAIL_FROM, ...message });
  }

  /** Checks the SMTP login without sending anything. */
  verify() {
    return this.transporter.verify();
  }
}

/**
 * DEVELOPMENT OTP MODE. Used only when SMTP_HOST is empty and NODE_ENV !== 'production'
 * (enforced in config/env.ts). The email body is printed to the server console so you can
 * complete sign-up locally without an email account.
 */
class DevConsoleProvider implements EmailProvider {
  readonly name = 'dev-console';

  async send(message: EmailMessage) {
    const bar = '='.repeat(64);
    console.log(
      `\n${bar}\n  DEVELOPMENT EMAIL (not sent - configure SMTP_* to deliver real email)\n${bar}\n` +
        `  To:      ${message.to}\n  Subject: ${message.subject}\n\n${message.text
          .split('\n')
          .map((l) => `  ${l}`)
          .join('\n')}\n${bar}\n`,
    );
  }
}

const provider: EmailProvider = env.smtpConfigured ? new SmtpProvider() : new DevConsoleProvider();
logger.info(`Email provider: ${provider.name}${env.smtpConfigured ? ` (${env.SMTP_HOST}:${env.SMTP_PORT})` : ''}`);

/** Called once at server start: logs whether the SMTP credentials work (never logs secrets). */
export async function verifyEmailTransport() {
  if (!(provider instanceof SmtpProvider)) return;
  try {
    await provider.verify();
    logger.info('SMTP connection verified, OTP emails will be delivered');
  } catch (err) {
    logger.error('SMTP connection failed, OTP emails cannot be sent. Check SMTP_* settings.', {
      reason: (err as Error).message,
    });
  }
}

export const emailService = {
  providerName: provider.name,

  async sendOtp(to: string, name: string, otp: string, purpose: 'verify-email' | 'reset-password') {
    const isVerify = purpose === 'verify-email';
    const subject = isVerify ? 'Verify your email - Notes & Chocolates' : 'Reset your password - Notes & Chocolates';
    const intro = isVerify
      ? 'Use this code to verify your email and activate your account.'
      : 'Use this code to reset your password. If you did not request this, you can ignore this email.';
    const text = `Hi ${name},\n\n${intro}\n\nYour code: ${otp}\n\nThis code expires in 5 minutes.\n\n- Notes & Chocolates`;
    const html = `
      <div style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:480px;margin:auto;padding:32px;color:#0f172a">
        <h2 style="margin:0 0 8px">Hi ${escapeHtml(name)},</h2>
        <p style="color:#475569;line-height:1.6">${intro}</p>
        <div style="font-size:32px;letter-spacing:10px;font-weight:700;background:#eef2ff;color:#4338ca;padding:16px 24px;border-radius:12px;text-align:center;margin:24px 0">${otp}</div>
        <p style="color:#64748b;font-size:13px">This code expires in 5 minutes. Never share it with anyone.</p>
      </div>`;
    await provider.send({ to, subject, text, html });
  },
};

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
