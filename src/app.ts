import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env';
import routes from './routes';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';
import { globalLimiter } from './middlewares/rateLimit';

/** FRONTEND_URL entries may use one leading wildcard label, e.g. https://*.vercel.app for preview deploys. */
const originPatterns = env.frontendOrigins.map((o) =>
  o.includes('*') ? new RegExp(`^${o.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace('*', '[a-z0-9-]+')}$`, 'i') : o,
);

function isAllowedOrigin(origin: string) {
  return originPatterns.some((p) => (typeof p === 'string' ? p === origin : p.test(origin)));
}

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  // Correct client IPs for rate limiting behind Render's proxy (and Vercel's, when rewritten).
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(
    helmet({
      // Files are fetched cross-origin by the frontend (localhost:3000 -> :5000).
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: (origin, cb) => {
        // Allow same-origin / server-to-server (no Origin header) and configured frontends.
        if (!origin || isAllowedOrigin(origin)) return cb(null, true);
        cb(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: ['Content-Disposition'],
      maxAge: 600,
    }),
  );
  // API responses are per-user: never let a CDN/proxy (e.g. Vercel rewrites) cache them.
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());
  if (!env.isTest) {
    // Log method, path (without query string) and status only - never bodies.
    app.use(morgan(':method :url :status :response-time ms', { skip: (req) => req.url === '/api/health' }));
  }

  app.use('/api', globalLimiter, routes);
  app.get('/', (_req, res) => res.json({ success: true, data: { name: 'College Notes & Chocolates API', docs: '/api/health' } }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
