import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { NoteModel, OtpModel, ReviewModel, TransactionModel, UserModel } from '../models';
import { storageService } from '../services/storage.service';
import { buildPdf, type PdfBlock } from '../utils/simplePdf';
import { randomId } from '../utils/crypto';
import { CHOCOLATE, MIME_BY_EXT } from '../config/constants';
import { COLLEGE, SEED_NOTES, SEED_PASSWORD, SEED_USERS, type SeedNote } from './seedData';
import { logger } from '../utils/logger';
import { ratingAggregates } from '../utils/rating';

// Deterministic PRNG so every seed run produces the same data.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(42);
const pick = <T>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000 - Math.floor(rand() * 8 * 3600 * 1000));

const SUPPORT_MESSAGES = [
  'These notes saved my exam prep, thank you!',
  'Super clear explanations. Keep sharing!',
  'The worked examples are gold.',
  'Finally understood this topic. Thanks a ton!',
  '',
  'Exactly what I needed the night before the test.',
  'Great formatting and very easy to revise from.',
  '',
];

const REVIEW_COMMENTS: Record<number, string[]> = {
  5: [
    'Exactly what I needed before the exam. Super clear!',
    'Best notes on this topic I have found. The examples are excellent.',
    'Well structured and easy to revise from. Thank you!',
    'Concise, accurate and beautifully organised.',
  ],
  4: [
    'Very helpful overall. A couple more solved examples would make it perfect.',
    'Good coverage of the syllabus, clear explanations.',
    'Solid notes, saved me a lot of time.',
  ],
  3: ['Decent summary, but some topics are only briefly covered.', 'Useful as a quick revision, not detailed enough for first-time learning.'],
  2: ['Some sections felt incomplete. Hope this gets updated.', 'A few formulas seemed off, double-check before relying on it.'],
  1: ['Not very useful for our syllabus.'],
};

function blocksFor(note: SeedNote, author: string): PdfBlock[] {
  const blocks: PdfBlock[] = [
    { kind: 'title', text: note.title },
    { kind: 'text', text: `${note.subject} | ${note.course} | ${note.academicYear}, Semester ${note.semester} | Prepared by ${author}` },
    { kind: 'heading', text: 'Overview' },
    { kind: 'text', text: note.description },
  ];
  for (const s of note.sections) {
    blocks.push({ kind: 'heading', text: s.heading });
    for (const p of s.points) blocks.push({ kind: 'bullet', text: p });
  }
  blocks.push({ kind: 'heading', text: 'Summary' });
  blocks.push({
    kind: 'text',
    text: 'Revise the key points above, attempt the practice questions from your syllabus, and discuss doubts with classmates or faculty. Shared on Notes & Chocolates.',
  });
  return blocks;
}

function textFor(note: SeedNote, author: string): string {
  const lines = [note.title.toUpperCase(), '='.repeat(note.title.length), `${note.subject} | ${note.course} | ${note.academicYear}, Sem ${note.semester}`, `Prepared by ${author}`, '', note.description, ''];
  for (const s of note.sections) {
    lines.push(s.heading, '-'.repeat(s.heading.length), ...s.points.map((p) => `  * ${p}`), '');
  }
  return lines.join('\n');
}

export async function seedDatabase({ log = true } = {}) {
  const say = (m: string) => log && logger.info(m);

  // Reset collections (transactions are append-only in the app, so drop at the collection level).
  for (const model of [UserModel, NoteModel, TransactionModel, OtpModel, ReviewModel] as const) {
    await (model as typeof UserModel).collection.drop().catch(() => undefined);
  }
  await Promise.all([UserModel.syncIndexes(), NoteModel.syncIndexes(), TransactionModel.syncIndexes(), OtpModel.syncIndexes(), ReviewModel.syncIndexes()]);

  // Stored files (GridFS buckets).
  for (const c of ['notes.files', 'notes.chunks', 'avatars.files', 'avatars.chunks']) {
    await mongoose.connection.db!.dropCollection(c).catch(() => undefined);
  }

  // Users
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 12);
  const users = new Map<string, mongoose.Types.ObjectId>();
  const names = new Map<string, string>();
  const designations = new Map<string, 'student' | 'teacher'>();
  for (const [i, u] of SEED_USERS.entries()) {
    const { key, ...data } = u;
    const doc = await UserModel.create({
      ...data,
      password: passwordHash,
      college: COLLEGE,
      isEmailVerified: true,
      createdAt: daysAgo(200 - i * 5),
    });
    users.set(key, doc._id);
    names.set(key, doc.name);
    designations.set(key, doc.designation);
  }
  say(`Seeded ${users.size} users`);

  // Notes with real, viewable files (stored in GridFS)
  const noteDocs: { id: mongoose.Types.ObjectId; by: string; title: string }[] = [];
  for (const [i, n] of SEED_NOTES.entries()) {
    const author = names.get(n.by)!;
    const slug = n.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    const buffer = n.format === 'pdf' ? buildPdf(blocksFor(n, author), `${n.title} - ${COLLEGE}`) : Buffer.from(textFor(n, author), 'utf8');
    const storageKey = await storageService.save('notes', buffer, `${slug}.${n.format}`, MIME_BY_EXT[n.format]);

    const id = new mongoose.Types.ObjectId();
    await NoteModel.create({
      _id: id,
      title: n.title,
      description: n.description,
      subject: n.subject,
      department: n.department,
      course: n.course,
      academicYear: n.academicYear,
      semester: n.semester,
      fileUrl: `/api/notes/${id}/download`,
      storageKey,
      fileName: `${slug}.${n.format}`,
      fileType: n.format,
      mimeType: MIME_BY_EXT[n.format],
      fileSize: buffer.length,
      uploadedBy: users.get(n.by),
      creatorName: author,
      creatorDesignation: designations.get(n.by),
      downloadCount: 5 + Math.floor(rand() * 180),
      createdAt: daysAgo(170 - i * 8),
    });
    noteDocs.push({ id, by: n.by, title: n.title });
  }
  say(`Seeded ${noteDocs.length} notes with files`);

  // Mock transactions: mostly successful, some failed/cancelled, spread over ~6 months.
  const userKeys = SEED_USERS.map((u) => u.key);
  const txns: Record<string, unknown>[] = [];
  const credits = new Map<string, { chocolates: number; amount: number }>();
  const noteChocolates = new Map<string, number>();
  const statuses = [...Array(26).fill('SUCCESS'), ...Array(5).fill('FAILED'), ...Array(3).fill('CANCELLED')] as string[];

  for (const [i, status] of statuses.entries()) {
    const note = pick(noteDocs);
    let supporter = pick(userKeys);
    while (supporter === note.by) supporter = pick(userKeys);
    const quantity = pick([1, 2, 3, 3, 5, 5, 10, 2, 1, 4]);
    const amount = quantity * CHOCOLATE.UNIT_PRICE_INR;
    const created = daysAgo(Math.floor(rand() * 175) + 1 + (i % 3));
    const completed = new Date(created.getTime() + 40_000);
    txns.push({
      transactionId: randomId('TXN'),
      supporterId: users.get(supporter),
      creatorId: users.get(note.by),
      noteId: note.id,
      supporterName: names.get(supporter),
      creatorName: names.get(note.by),
      noteTitle: note.title,
      chocolateQuantity: quantity,
      unitPrice: CHOCOLATE.UNIT_PRICE_INR,
      amount,
      message: status === 'SUCCESS' ? pick(SUPPORT_MESSAGES) : '',
      paymentMethod: 'DEMO_UPI',
      paymentStatus: status,
      paymentReference: randomId('DEMO-UPI', 4),
      payeeVpa: `${names.get(note.by)!.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '')}@demo-upi`,
      isSimulated: true,
      failureReason: status === 'FAILED' ? 'Payment declined (simulated)' : status === 'CANCELLED' ? 'Cancelled by supporter' : undefined,
      expiresAt: new Date(created.getTime() + CHOCOLATE.PENDING_TTL_MS),
      completedAt: completed,
      createdAt: created,
      updatedAt: completed,
    });
    if (status === 'SUCCESS') {
      const c = credits.get(note.by) ?? { chocolates: 0, amount: 0 };
      credits.set(note.by, { chocolates: c.chocolates + quantity, amount: c.amount + amount });
      noteChocolates.set(String(note.id), (noteChocolates.get(String(note.id)) ?? 0) + quantity);
    }
  }
  await TransactionModel.insertMany(txns, { lean: true });

  // Balances are derived from successful transactions so everything stays consistent.
  for (const [key, c] of credits) {
    await UserModel.updateOne({ _id: users.get(key) }, { $set: { chocolateBalance: c.chocolates, totalEarnings: c.amount } });
  }
  for (const [noteId, count] of noteChocolates) {
    await NoteModel.updateOne({ _id: noteId }, { $set: { chocolateCount: count } });
  }
  say(`Seeded ${txns.length} mock transactions (${statuses.filter((s) => s === 'SUCCESS').length} successful)`);

  // Reviews: 0-4 per note from other users, skewed positive like real feedback.
  const reviews: Record<string, unknown>[] = [];
  for (const note of noteDocs) {
    const reviewers = userKeys.filter((k) => k !== note.by).sort(() => rand() - 0.5).slice(0, Math.floor(rand() * 5));
    for (const key of reviewers) {
      const rating = pick([5, 5, 5, 4, 4, 4, 3, 5, 4, 2]);
      const created = daysAgo(Math.floor(rand() * 120) + 1);
      reviews.push({
        noteId: note.id,
        userId: users.get(key),
        rating,
        comment: rand() < 0.75 ? pick(REVIEW_COMMENTS[rating]) : '',
        createdAt: created,
        updatedAt: created,
      });
    }
  }
  if (reviews.length) await ReviewModel.insertMany(reviews);
  const agg = await ReviewModel.aggregate<{ _id: mongoose.Types.ObjectId; sum: number; count: number }>([
    { $group: { _id: '$noteId', sum: { $sum: '$rating' }, count: { $sum: 1 } } },
  ]);
  for (const a of agg) {
    await NoteModel.updateOne({ _id: a._id }, { $set: ratingAggregates(a.sum, a.count) });
  }
  say(`Seeded ${reviews.length} reviews`);

  return { users: users.size, notes: noteDocs.length, transactions: txns.length, reviews: reviews.length };
}

if (require.main === module) {
  (async () => {
    await connectDatabase(env.MONGODB_URI);
    await seedDatabase();
    logger.info(`Done. Sign in with any seeded email and password "${SEED_PASSWORD}" (see README).`);
    await disconnectDatabase();
  })().catch(async (err) => {
    logger.error('Seeding failed', { message: (err as Error).message });
    await disconnectDatabase().catch(() => undefined);
    process.exit(1);
  });
}
