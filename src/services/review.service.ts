import mongoose, { type SortOrder } from 'mongoose';
import { NoteModel, ReviewModel } from '../models';
import { ApiError } from '../utils/ApiError';
import { buildMeta } from '../utils/response';
import { ratingAggregates } from '../utils/rating';
import type { AuthUser } from '../types';
import type { UpsertReviewInput } from '../validators/review.validator';

const REVIEWER_FIELDS = 'name designation profileImage department course position';

const SORTS: Record<string, Record<string, SortOrder>> = {
  newest: { createdAt: -1 },
  highest: { rating: -1, createdAt: -1 },
  lowest: { rating: 1, createdAt: -1 },
};

/** Recomputes a note's rating average/count from its reviews (always consistent, no drift). */
async function refreshAggregates(noteId: mongoose.Types.ObjectId | string) {
  const [row] = await ReviewModel.aggregate<{ sum: number; count: number }>([
    { $match: { noteId: new mongoose.Types.ObjectId(String(noteId)) } },
    { $group: { _id: null, sum: { $sum: '$rating' }, count: { $sum: 1 } } },
  ]);
  const { ratingAverage, ratingCount, ratingScore } = ratingAggregates(row?.sum ?? 0, row?.count ?? 0);
  await NoteModel.updateOne({ _id: noteId }, { $set: { ratingAverage, ratingCount, ratingScore } });
  return { ratingAverage, ratingCount };
}

async function summary(noteId: string) {
  const rows = await ReviewModel.aggregate<{ _id: number; count: number }>([
    { $match: { noteId: new mongoose.Types.ObjectId(noteId) } },
    { $group: { _id: '$rating', count: { $sum: 1 } } },
  ]);
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  let sum = 0;
  for (const r of rows) {
    distribution[r._id as 1 | 2 | 3 | 4 | 5] = r.count;
    total += r.count;
    sum += r._id * r.count;
  }
  return { average: total ? Math.round((sum / total) * 10) / 10 : 0, count: total, distribution };
}

/** Reviews follow the note's visibility: published for everyone, private for the owner only. */
async function loadVisibleNote(noteId: string, viewer?: AuthUser) {
  const note = await NoteModel.findById(noteId).select('status uploadedBy');
  if (!note || note.status === 'deleted') throw ApiError.notFound('Note not found');
  if (note.status === 'private' && String(note.uploadedBy) !== viewer?.id) throw ApiError.notFound('Note not found');
  return note;
}

export const reviewService = {
  async list(noteId: string, q: { page: number; limit: number; sort: string }, viewer?: AuthUser) {
    await loadVisibleNote(noteId, viewer);
    const filter = { noteId };
    const skip = (q.page - 1) * q.limit;
    const [items, total, stats, mine] = await Promise.all([
      ReviewModel.find(filter).sort(SORTS[q.sort] ?? SORTS.newest).skip(skip).limit(q.limit).populate({ path: 'userId', select: REVIEWER_FIELDS }).lean(),
      ReviewModel.countDocuments(filter),
      summary(noteId),
      viewer ? ReviewModel.findOne({ noteId, userId: viewer.id }).lean() : null,
    ]);
    return { reviews: items, summary: stats, myReview: mine, meta: buildMeta(q.page, q.limit, total) };
  },

  /** Creates the viewer's review, or updates it if one exists (one review per user per note). */
  async upsert(noteId: string, viewer: AuthUser, input: UpsertReviewInput) {
    const note = await loadVisibleNote(noteId, viewer);
    if (note.status !== 'published') throw ApiError.badRequest('Only public notes can be reviewed');
    if (String(note.uploadedBy) === viewer.id) {
      throw ApiError.badRequest("You can't review your own note", undefined, 'SELF_REVIEW');
    }
    const existing = await ReviewModel.exists({ noteId, userId: viewer.id });
    const review = await ReviewModel.findOneAndUpdate(
      { noteId, userId: viewer.id },
      { $set: { rating: input.rating, comment: input.comment } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    ).populate({ path: 'userId', select: REVIEWER_FIELDS });
    const aggregates = await refreshAggregates(noteId);
    return { review: review!.toJSON(), aggregates, created: !existing };
  },

  async removeMine(noteId: string, viewer: AuthUser) {
    const deleted = await ReviewModel.findOneAndDelete({ noteId, userId: viewer.id });
    if (!deleted) throw ApiError.notFound("You haven't reviewed this note");
    return refreshAggregates(noteId);
  },
};
