import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { DESIGNATIONS, NOTE_STATUSES } from '../config/constants';

const noteSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 3000, default: '' },
    subject: { type: String, required: true, trim: true, maxlength: 80 },
    department: { type: String, required: true, trim: true, maxlength: 80 },
    course: { type: String, required: true, trim: true, maxlength: 80 },
    academicYear: { type: String, required: true, trim: true, maxlength: 30 },
    semester: { type: Number, min: 1, max: 12 },
    /** Public, auth-guarded download route. The file itself is never served statically. */
    fileUrl: { type: String, required: true },
    /** Internal storage key (GridFS file id) - never sent to clients. */
    storageKey: { type: String, required: true, select: false },
    fileName: { type: String, required: true, maxlength: 255 },
    fileType: { type: String, required: true, lowercase: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true, min: 0 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Denormalised creator snapshot: enables student/teacher filtering without a join.
    creatorName: { type: String, required: true },
    creatorDesignation: { type: String, enum: DESIGNATIONS, required: true },
    downloadCount: { type: Number, default: 0, min: 0 },
    chocolateCount: { type: Number, default: 0, min: 0 },
    // Review aggregates, recomputed from the Review collection on every write.
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    /** Bayesian average used for 'Top rated' sorting (see utils/rating.ts). */
    ratingScore: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: NOTE_STATUSES, default: 'published', index: true },
    deletedAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.storageKey;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// Search + filter indexes
noteSchema.index({ title: 'text', subject: 'text', description: 'text' }, { weights: { title: 5, subject: 3, description: 1 } });
noteSchema.index({ status: 1, createdAt: -1 });
noteSchema.index({ status: 1, downloadCount: -1 });
noteSchema.index({ status: 1, chocolateCount: -1 });
noteSchema.index({ status: 1, ratingScore: -1, ratingCount: -1 });
noteSchema.index({ status: 1, department: 1, academicYear: 1, semester: 1 });
noteSchema.index({ status: 1, creatorDesignation: 1 });
noteSchema.index({ status: 1, subject: 1 });
noteSchema.index({ status: 1, fileType: 1 });
noteSchema.index({ uploadedBy: 1, status: 1, createdAt: -1 });

export type Note = InferSchemaType<typeof noteSchema>;
export type NoteDocument = HydratedDocument<Note>;
export const NoteModel = model('Note', noteSchema);
