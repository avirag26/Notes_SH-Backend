import mongoose from 'mongoose';
import { logger } from '../utils/logger';

let transactionsSupported = false;

export async function connectDatabase(uri: string): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });

  // Multi-document transactions need a replica set (or a sharded cluster).
  try {
    const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    transactionsSupported = false;
  }
  logger.info(
    `MongoDB connected (db: ${mongoose.connection.name}); multi-document transactions ${
      transactionsSupported ? 'enabled' : 'unavailable, using atomic conditional updates'
    }`,
  );
}

export function supportsTransactions(): boolean {
  return transactionsSupported;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
