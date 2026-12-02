/* Minimal logger. Never pass passwords, OTPs, tokens or secrets to it. */
const ts = () => new Date().toISOString();
const fmt = (meta?: Record<string, unknown>) => (meta ? ` ${JSON.stringify(meta)}` : '');

export const logger = {
  info: (msg: string, meta?: Record<string, unknown>) => console.log(`[${ts()}] INFO  ${msg}${fmt(meta)}`),
  warn: (msg: string, meta?: Record<string, unknown>) => console.warn(`[${ts()}] WARN  ${msg}${fmt(meta)}`),
  error: (msg: string, meta?: Record<string, unknown>) => console.error(`[${ts()}] ERROR ${msg}${fmt(meta)}`),
};
