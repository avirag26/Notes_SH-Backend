import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/database';
import { createApp } from './app';
import { logger } from './utils/logger';
import { verifyEmailTransport } from './services/email.service';

export async function startServer(mongoUri = env.MONGODB_URI) {
  await connectDatabase(mongoUri);
  if (env.AUTO_SEED) {
    const { UserModel } = await import('./models/index.js');
    if ((await UserModel.estimatedDocumentCount()) === 0) {
      logger.info('AUTO_SEED: empty database, seeding demo data...');
      const { seedDatabase } = await import('./scripts/seed.js');
      await seedDatabase();
    }
  }
  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    if (env.devEmailMode) logger.warn('DEVELOPMENT OTP MODE: SMTP is not configured, OTP emails are printed to this console.');
    void verifyEmailTransport();
  });

  const shutdown = async (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close();
    await disconnectDatabase();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    logger.error('Failed to start server', { message: (err as Error).message });
    process.exit(1);
  });
}
