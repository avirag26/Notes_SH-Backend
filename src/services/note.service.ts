import type { FilterQuery, SortOrder } from 'mongoose';
import { NoteModel, UserModel, PUBLIC_USER_FIELDS, type Note } from '../models';
import { MIME_BY_EXT, PREVIEWABLE_EXTS } from '../config/constants';
import { ApiError } from '../utils/ApiError';
import { escapeRegex } from '../utils/pagination';
import { buildMeta } from '../utils/response';
import { extensionOf } from '../middlewares/upload';
import { storageService } from './storage.service';
import type { ListNotesQuery } from '../validators/note.validator';
import type { AuthUser } from '../types';

type NoteInput = {
  title?: string;
  description?: string;
  subject?: string;
  department?: string;
  course?: string;
  academicYear?: string;
  semester?: number;
  status?: 'published' | 'private';
};

const CREATOR_POPULATE = { path: 'uploadedBy', select: 'name designation department college profileImage chocolateBalance' };

const SORTS: Record<ListNotesQuery['sort'], Record<string, SortOrder>> = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  downloads: { downloadCount: -1, createdAt: -1 },
  supported: { chocolateCount: -1, createdAt: -1 },
  rating: { ratingScore: -1, ratingCount: -1, createdAt: -1 },
};

/** Writes the uploaded file to storage and returns the note's file metadata. */
async function storeFile(file: Express.Multer.File) {
  const ext = extensionOf(file.originalname);
  const mimeType = MIME_BY_EXT[ext] ?? 'application/octet-stream';
  const fileName = file.originalname.slice(0, 255);
  const storageKey = await storageService.save('notes', file.buffer, fileName, mimeType);
  return { storageKey, fileName, fileType: ext === 'jpeg' ? 'jpg' : ext, mimeType, fileSize: file.size };
}

/** A note is visible to everyone when published, and to its owner when private. Deleted is never visible. */
function canView(note: { status: string; uploadedBy: unknown }, viewer?: AuthUser) {
  if (note.status === 'published') return true;
  if (note.status === 'private') return Boolean(viewer && ownerId(note.uploadedBy) === viewer.id);
  return false;
}

function ownerId(uploadedBy: unknown): string {
  if (uploadedBy && typeof uploadedBy === 'object' && '_id' in uploadedBy) return String((uploadedBy as { _id: unknown })._id);
  return String(uploadedBy);
}

export const noteService = {
  async create(userId: string, input: NoteInput, file: Express.Multer.File) {
    const user = await UserModel.findById(userId).select('name designation');
    if (!user) throw ApiError.unauthorized();
    const meta = await storeFile(file);
    const note = new NoteModel({
      ...input,
      ...meta,
      uploadedBy: user._id,
      creatorName: user.name,
      creatorDesignation: user.designation,
    });
    note.fileUrl = `/api/notes/${note._id}/download`;
    try {
      await note.save();
    } catch (err) {
      await storageService.remove('notes', meta.storageKey);
      throw err;
    }
    return note.populate(CREATOR_POPULATE);
  },

  async list(q: ListNotesQuery) {
    const filter: FilterQuery<Note> = { status: 'published' };
    if (q.q) {
      const rx = new RegExp(escapeRegex(q.q), 'i');
      filter.$or = [{ title: rx }, { subject: rx }];
    }
    if (q.subject) filter.subject = new RegExp(`^${escapeRegex(q.subject)}$`, 'i');
    if (q.department) filter.department = q.department;
    if (q.course) filter.course = q.course;
    if (q.academicYear) filter.academicYear = q.academicYear;
    if (q.semester) filter.semester = q.semester;
    if (q.fileType) filter.fileType = q.fileType === 'jpeg' ? 'jpg' : q.fileType;
    if (q.uploaderType !== 'all') filter.creatorDesignation = q.uploaderType;

    const skip = (q.page - 1) * q.limit;
    const [items, total] = await Promise.all([
      NoteModel.find(filter).sort(SORTS[q.sort]).skip(skip).limit(q.limit).populate(CREATOR_POPULATE).lean({ virtuals: false }),
      NoteModel.countDocuments(filter),
    ]);
    return { items: items.map(stripInternal), meta: buildMeta(q.page, q.limit, total) };
  },

  async getById(id: string, viewer?: AuthUser) {
    const note = await NoteModel.findById(id).populate({ path: 'uploadedBy', select: PUBLIC_USER_FIELDS }).lean();
    if (!note || !canView(note, viewer)) throw ApiError.notFound('Note not found');

    const related = await NoteModel.find({
      _id: { $ne: note._id },
      status: 'published',
      $or: [{ subject: note.subject }, { department: note.department, course: note.course }],
    })
      .sort({ chocolateCount: -1, downloadCount: -1 })
      .limit(4)
      .populate(CREATOR_POPULATE)
      .lean();

    const isOwner = Boolean(viewer && ownerId(note.uploadedBy) === viewer.id);
    return {
      note: { ...stripInternal(note), previewable: PREVIEWABLE_EXTS.includes(note.fileType) },
      related: related.map(stripInternal),
      isOwner,
    };
  },

  async update(id: string, userId: string, input: NoteInput, file?: Express.Multer.File) {
    const note = await NoteModel.findById(id).select('+storageKey');
    if (!note || note.status === 'deleted') throw ApiError.notFound('Note not found');
    if (String(note.uploadedBy) !== userId) throw ApiError.forbidden('Only the owner can edit this note');

    const oldKey = note.storageKey;
    const meta = file ? await storeFile(file) : null;
    note.set(input);
    if (meta) note.set(meta);
    try {
      await note.save();
    } catch (err) {
      if (meta) await storageService.remove('notes', meta.storageKey);
      throw err;
    }
    if (meta && oldKey) await storageService.remove('notes', oldKey);
    return note.populate(CREATOR_POPULATE);
  },

  /** Soft delete: keeps the record for transaction history, removes the stored file. */
  async remove(id: string, userId: string) {
    const note = await NoteModel.findById(id).select('+storageKey');
    if (!note || note.status === 'deleted') throw ApiError.notFound('Note not found');
    if (String(note.uploadedBy) !== userId) throw ApiError.forbidden('Only the owner can delete this note');
    note.status = 'deleted';
    note.deletedAt = new Date();
    await note.save();
    await storageService.remove('notes', note.storageKey);
  },

  async myUploads(userId: string, q: { page: number; limit: number; status: string; q?: string }) {
    const filter: FilterQuery<Note> = { uploadedBy: userId, status: q.status === 'all' ? { $ne: 'deleted' } : q.status };
    if (q.q) filter.title = new RegExp(escapeRegex(q.q), 'i');
    const skip = (q.page - 1) * q.limit;
    const [items, total] = await Promise.all([
      NoteModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(q.limit).lean(),
      NoteModel.countDocuments(filter),
    ]);
    return { items: items.map(stripInternal), meta: buildMeta(q.page, q.limit, total) };
  },

  /** Resolves a file for streaming. Downloads (not previews) bump the counter for non-owners. */
  async resolveFile(id: string, viewer: AuthUser, mode: 'download' | 'preview') {
    const note = await NoteModel.findById(id).select('+storageKey');
    if (!note || !canView(note, viewer)) throw ApiError.notFound('File not found');
    if (mode === 'preview' && !PREVIEWABLE_EXTS.includes(note.fileType)) {
      throw ApiError.badRequest('Preview is not available for this file type. Please download it instead.');
    }
    if (!(await storageService.exists('notes', note.storageKey))) throw ApiError.gone('The file is no longer available');

    if (mode === 'download' && String(note.uploadedBy) !== viewer.id) {
      await NoteModel.updateOne({ _id: note._id }, { $inc: { downloadCount: 1 } });
    }
    return { storageKey: note.storageKey, fileName: note.fileName, mimeType: MIME_BY_EXT[note.fileType] ?? 'application/octet-stream' };
  },

  async listByCreator(creatorId: string, q: { page: number; limit: number }) {
    const filter: FilterQuery<Note> = { uploadedBy: creatorId, status: 'published' };
    const skip = (q.page - 1) * q.limit;
    const [items, total] = await Promise.all([
      NoteModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(q.limit).populate(CREATOR_POPULATE).lean(),
      NoteModel.countDocuments(filter),
    ]);
    return { items: items.map(stripInternal), meta: buildMeta(q.page, q.limit, total) };
  },

  async filterOptions() {
    const match = { status: 'published' };
    const [departments, subjects, courses, academicYears, fileTypes] = await Promise.all([
      NoteModel.distinct('department', match),
      NoteModel.distinct('subject', match),
      NoteModel.distinct('course', match),
      NoteModel.distinct('academicYear', match),
      NoteModel.distinct('fileType', match),
    ]);
    const sort = (a: string[]) => a.filter(Boolean).sort((x, y) => x.localeCompare(y));
    return {
      departments: sort(departments),
      subjects: sort(subjects),
      courses: sort(courses),
      academicYears: sort(academicYears),
      fileTypes: sort(fileTypes),
    };
  },
};

function stripInternal<T extends Record<string, unknown>>(note: T) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { storageKey, __v, ...rest } = note as T & { storageKey?: string; __v?: number };
  return rest;
}
