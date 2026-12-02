import { Readable } from 'stream';
import mongoose from 'mongoose';
import { GridFSBucket, ObjectId } from 'mongodb';
import { logger } from '../utils/logger';

/**
 * File storage in MongoDB GridFS.
 *
 * Files live in the database (buckets `notes` and `avatars`), so the API server keeps no local state.
 * That makes it safe on hosts with ephemeral disks such as Render, Railway or Heroku. To move to
 * S3/R2 later, re-implement these four functions; callers only ever see opaque string keys.
 */
export type Bucket = 'notes' | 'avatars';

function bucket(name: Bucket) {
  const db = mongoose.connection.db;
  if (!db) throw new Error('Database not connected');
  return new GridFSBucket(db, { bucketName: name });
}

function toId(key: string): ObjectId | null {
  return ObjectId.isValid(key) && String(new ObjectId(key)) === key ? new ObjectId(key) : null;
}

export const storageService = {
  /** Stores a buffer and returns its storage key. */
  save(name: Bucket, buffer: Buffer, filename: string, contentType: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const upload = bucket(name).openUploadStream(filename, { metadata: { contentType } });
      Readable.from(buffer)
        .pipe(upload)
        .on('error', reject)
        .on('finish', () => resolve(String(upload.id)));
    });
  },

  async exists(name: Bucket, key: string): Promise<boolean> {
    const id = toId(key);
    if (!id) return false;
    return (await bucket(name).find({ _id: id }).limit(1).toArray()).length > 0;
  },

  /** Readable stream of the file (callers should check `exists` first). */
  open(name: Bucket, key: string) {
    const id = toId(key);
    if (!id) throw new Error('Invalid storage key');
    return bucket(name).openDownloadStream(id);
  },

  async remove(name: Bucket, key: string | undefined | null) {
    const id = key ? toId(key) : null;
    if (!id) return;
    try {
      await bucket(name).delete(id);
    } catch (err) {
      if (!/FileNotFound/i.test((err as Error).message)) logger.warn('Could not delete stored file', { bucket: name });
    }
  },
};
