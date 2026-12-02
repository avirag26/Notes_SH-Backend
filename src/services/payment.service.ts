import mongoose, { type ClientSession } from 'mongoose';
import { CHOCOLATE } from '../config/constants';
import { supportsTransactions } from '../config/database';
import { NoteModel, TransactionModel, UserModel } from '../models';
import { ApiError } from '../utils/ApiError';
import { randomId } from '../utils/crypto';
import { buildMeta } from '../utils/response';
import { logger } from '../utils/logger';
import type { CreatePaymentInput } from '../validators/payment.validator';

/**
 * MOCK PAYMENT SERVICE - no real money moves, no gateway is contacted.
 *
 * Flow: create (PENDING) -> simulate-success | simulate-failure | cancel | expiry.
 *
 * Double-processing protection: the PENDING -> final transition is a single conditional
 * `findOneAndUpdate({ paymentStatus: 'PENDING' })`. Only one request can win it; the creator is
 * credited only by the winner. When MongoDB runs as a replica set, the status change and the
 * credits run inside one multi-document transaction, so they commit or roll back together.
 *
 * To integrate a real provider (e.g. Razorpay), replace `simulateSuccess` with a webhook handler
 * that verifies the provider signature, then calls `finalizeSuccess` with the provider reference.
 */

const demoVpa = (name: string) =>
  `${name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 20) || 'creator'}@demo-upi`;

async function withOptionalTransaction<T>(fn: (session?: ClientSession) => Promise<T>): Promise<T> {
  if (!supportsTransactions()) return fn(undefined);
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

function idFilter(id: string) {
  return mongoose.isValidObjectId(id) ? { _id: id } : { transactionId: id };
}

async function loadOwnedPending(id: string, supporterId: string) {
  const txn = await TransactionModel.findOne(idFilter(id));
  if (!txn || String(txn.supporterId) !== supporterId) throw ApiError.notFound('Transaction not found');
  if (txn.paymentStatus !== 'PENDING') {
    throw ApiError.conflict(`This payment was already processed (status: ${txn.paymentStatus})`, 'ALREADY_PROCESSED');
  }
  if (txn.expiresAt.getTime() < Date.now()) {
    await TransactionModel.updateOne(
      { _id: txn._id, paymentStatus: 'PENDING' },
      { $set: { paymentStatus: 'EXPIRED', failureReason: 'Payment session expired', completedAt: new Date() } },
    );
    throw ApiError.conflict('This payment session has expired. Please start a new one.', 'PAYMENT_EXPIRED');
  }
  return txn;
}

export const paymentService = {
  async create(supporterId: string, input: CreatePaymentInput) {
    const quantity = input.chocolateQuantity ?? input.amount! / CHOCOLATE.UNIT_PRICE_INR;
    const amount = quantity * CHOCOLATE.UNIT_PRICE_INR; // server-side price, always

    const note = await NoteModel.findById(input.noteId).select('title status uploadedBy');
    if (!note || note.status !== 'published') throw ApiError.notFound('Note not found');
    if (String(note.uploadedBy) === supporterId) {
      throw ApiError.badRequest('You cannot send chocolates to your own notes', undefined, 'SELF_SUPPORT');
    }

    const [supporter, creator] = await Promise.all([
      UserModel.findById(supporterId).select('name'),
      UserModel.findById(note.uploadedBy).select('name profileImage designation department'),
    ]);
    if (!supporter || !creator) throw ApiError.notFound('User not found');

    const txn = await TransactionModel.create({
      transactionId: randomId('TXN'),
      supporterId: supporter._id,
      creatorId: creator._id,
      noteId: note._id,
      supporterName: supporter.name,
      creatorName: creator.name,
      noteTitle: note.title,
      chocolateQuantity: quantity,
      unitPrice: CHOCOLATE.UNIT_PRICE_INR,
      amount,
      message: input.message,
      paymentReference: randomId('DEMO-UPI', 4),
      payeeVpa: demoVpa(creator.name),
      expiresAt: new Date(Date.now() + CHOCOLATE.PENDING_TTL_MS),
    });

    return { transaction: txn.toJSON(), creator: creator.toJSON() };
  },

  async simulateSuccess(id: string, supporterId: string) {
    const pending = await loadOwnedPending(id, supporterId);

    // Re-verify the amount against the server-side price before crediting anyone.
    if (pending.amount !== pending.chocolateQuantity * CHOCOLATE.UNIT_PRICE_INR || pending.amount <= 0) {
      await TransactionModel.updateOne(
        { _id: pending._id, paymentStatus: 'PENDING' },
        { $set: { paymentStatus: 'FAILED', failureReason: 'Amount verification failed', completedAt: new Date() } },
      );
      throw ApiError.badRequest('Payment amount verification failed', undefined, 'AMOUNT_MISMATCH');
    }

    const result = await withOptionalTransaction(async (session) => {
      // The single winner of this conditional update is the only request allowed to credit.
      const won = await TransactionModel.findOneAndUpdate(
        { _id: pending._id, paymentStatus: 'PENDING', expiresAt: { $gt: new Date() } },
        { $set: { paymentStatus: 'SUCCESS', completedAt: new Date() } },
        { new: true, session },
      );
      if (!won) return null;

      await UserModel.updateOne(
        { _id: won.creatorId },
        { $inc: { chocolateBalance: won.chocolateQuantity, totalEarnings: won.amount } },
        { session },
      );
      await NoteModel.updateOne({ _id: won.noteId }, { $inc: { chocolateCount: won.chocolateQuantity } }, { session });
      return won;
    });

    if (!result) {
      const current = await TransactionModel.findById(pending._id).select('paymentStatus');
      throw ApiError.conflict(
        `This payment was already processed (status: ${current?.paymentStatus ?? 'unknown'})`,
        'ALREADY_PROCESSED',
      );
    }
    logger.info('Mock payment succeeded', { transactionId: result.transactionId, chocolates: result.chocolateQuantity });
    return result.toJSON();
  },

  async simulateFailure(id: string, supporterId: string, reason?: string) {
    const pending = await loadOwnedPending(id, supporterId);
    return finalizeWithoutCredit(pending._id, 'FAILED', reason || 'Payment declined (simulated)');
  },

  async cancel(id: string, supporterId: string) {
    const pending = await loadOwnedPending(id, supporterId);
    return finalizeWithoutCredit(pending._id, 'CANCELLED', 'Cancelled by supporter');
  },

  async getForParticipant(id: string, userId: string) {
    const txn = await TransactionModel.findOne(idFilter(id)).lean();
    if (!txn || (String(txn.supporterId) !== userId && String(txn.creatorId) !== userId)) {
      throw ApiError.notFound('Transaction not found');
    }
    return txn;
  },

  async listSent(userId: string, q: { page: number; limit: number; status: string }) {
    const filter: Record<string, unknown> = { supporterId: userId };
    if (q.status !== 'all') filter.paymentStatus = q.status;
    return paginate(filter, q);
  },

  async listReceived(userId: string, q: { page: number; limit: number; status: string }) {
    // Creators only ever see completed, successful support in their earnings history.
    const filter: Record<string, unknown> = { creatorId: userId, paymentStatus: q.status === 'all' ? 'SUCCESS' : q.status };
    return paginate(filter, q);
  },
};

async function finalizeWithoutCredit(id: unknown, status: 'FAILED' | 'CANCELLED', reason: string) {
  const updated = await TransactionModel.findOneAndUpdate(
    { _id: id, paymentStatus: 'PENDING' },
    { $set: { paymentStatus: status, failureReason: reason, completedAt: new Date() } },
    { new: true },
  );
  if (!updated) throw ApiError.conflict('This payment was already processed', 'ALREADY_PROCESSED');
  return updated.toJSON();
}

async function paginate(filter: Record<string, unknown>, q: { page: number; limit: number }) {
  const skip = (q.page - 1) * q.limit;
  const [items, total] = await Promise.all([
    TransactionModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(q.limit)
      .populate({ path: 'supporterId', select: 'name profileImage designation' })
      .populate({ path: 'creatorId', select: 'name profileImage designation' })
      .lean(),
    TransactionModel.countDocuments(filter),
  ]);
  return { items, meta: buildMeta(q.page, q.limit, total) };
}
