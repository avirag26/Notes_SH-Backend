/**
 * Zero-install development mode: starts a local single-node MongoDB *replica set* via
 * mongodb-memory-server (so multi-document transactions work), seeds it on first run, then boots
 * the API. Data persists in ./.mongo-data between restarts. Use `npm run dev` with a real
 * MONGODB_URI for normal development.
 */
import fs from 'fs';
import path from 'path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { logger } from './utils/logger';

async function main() {
  const dbPath = path.resolve(process.cwd(), '.mongo-data');
  fs.mkdirSync(dbPath, { recursive: true });

  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ dbPath, port: Number(process.env.MEMORY_MONGO_PORT) || 27027 }],
  });
  const uri = replSet.getUri('college-notes');
  logger.info(`Embedded MongoDB replica set running (data dir: .mongo-data)`);

  const { startServer } = await import('./server.js');
  await startServer(uri);

  const { UserModel } = await import('./models/index.js');
  if ((await UserModel.estimatedDocumentCount()) === 0) {
    logger.info('Empty database detected, seeding demo data...');
    const { seedDatabase } = await import('./scripts/seed.js');
    await seedDatabase();
  }

  const stop = async () => {
    await mongoose.disconnect().catch(() => undefined);
    await replSet.stop({ doCleanup: false });
  };
  process.once('SIGINT', () => void stop());
  process.once('SIGTERM', () => void stop());
}

main().catch((err) => {
  logger.error('Failed to start embedded development database', { message: (err as Error).message });
  process.exit(1);
});
