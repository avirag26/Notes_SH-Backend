import { Schema, model, type InferSchemaType } from 'mongoose';

/** One rating (1-5) with an optional comment, per user per note. */
const reviewSchema = new Schema(
  {
    noteId: { type: Schema.Types.ObjectId, ref: 'Note', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 1000, default: '' },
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

reviewSchema.index({ noteId: 1, userId: 1 }, { unique: true });
reviewSchema.index({ noteId: 1, createdAt: -1 });
reviewSchema.index({ userId: 1, createdAt: -1 });

export type Review = InferSchemaType<typeof reviewSchema>;
export const ReviewModel = model('Review', reviewSchema);
