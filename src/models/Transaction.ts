import { Schema, model, type HydratedDocument, type InferSchemaType, type Query } from 'mongoose';
import { PAYMENT_STATUSES } from '../config/constants';

/**
 * Mock "Buy Me a Chocolate" transaction.
 *
 * Immutability: a transaction may only change while it is PENDING (one transition to a final
 * state). Every update query must filter on `paymentStatus: 'PENDING'`, and deletes are blocked,
 * so the history is append-only. See the guards at the bottom of this file.
 */
const transactionSchema = new Schema(
  {
    transactionId: { type: String, required: true, unique: true },
    supporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    creatorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    noteId: { type: Schema.Types.ObjectId, ref: 'Note', required: true },
    // Snapshots so history stays readable even if names/titles change later.
    supporterName: { type: String, required: true },
    creatorName: { type: String, required: true },
    noteTitle: { type: String, required: true },
    chocolateQuantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, default: 'INR' },
    message: { type: String, trim: true, maxlength: 280, default: '' },
    paymentMethod: { type: String, default: 'DEMO_UPI' },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'PENDING' },
    /** Demo-only UPI-style reference; clearly not a real payment identifier. */
    paymentReference: { type: String, required: true },
    payeeVpa: { type: String, required: true },
    isSimulated: { type: Boolean, default: true, immutable: true },
    failureReason: { type: String },
    expiresAt: { type: Date, required: true },
    completedAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
  },
);

transactionSchema.index({ creatorId: 1, paymentStatus: 1, createdAt: -1 });
transactionSchema.index({ supporterId: 1, createdAt: -1 });
transactionSchema.index({ noteId: 1, paymentStatus: 1 });

// ---- Immutability guards -------------------------------------------------------------------
function requirePendingFilter(this: Query<unknown, unknown>) {
  const filter = this.getFilter() as Record<string, unknown>;
  if (filter.paymentStatus !== 'PENDING') {
    throw new Error('Transactions are immutable once finalised: updates must target PENDING transactions only');
  }
}
transactionSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace'], requirePendingFilter);

function blockDelete() {
  throw new Error('Transactions are append-only and cannot be deleted');
}
transactionSchema.pre(['deleteOne', 'deleteMany', 'findOneAndDelete'], blockDelete);

transactionSchema.pre('save', function () {
  if (!this.isNew && this.isModified()) {
    throw new Error('Transactions cannot be modified via save(); use a PENDING-guarded atomic update');
  }
});

export type Transaction = InferSchemaType<typeof transactionSchema>;
export type TransactionDocument = HydratedDocument<Transaction>;
export const TransactionModel = model('Transaction', transactionSchema);
