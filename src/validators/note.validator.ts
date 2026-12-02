import { z } from 'zod';
import { paginationQuery } from './common';

const semester = z
  .union([z.literal(''), z.coerce.number().int().min(1).max(12)])
  .optional()
  .transform((v) => (v === '' ? undefined : v));

// Base fields without defaults, so partial updates never overwrite omitted fields.
const noteFields = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140),
  description: z.string().trim().max(3000),
  subject: z.string().trim().min(2, 'Subject is required').max(80),
  department: z.string().trim().min(2, 'Department is required').max(80),
  course: z.string().trim().min(1, 'Course / class is required').max(80),
  academicYear: z.string().trim().min(1, 'Academic year is required').max(30),
  semester,
  status: z.enum(['published', 'private']),
});

export const createNoteSchema = noteFields.extend({
  description: noteFields.shape.description.optional().default(''),
  status: noteFields.shape.status.optional().default('published'),
});

export const updateNoteSchema = noteFields.partial();

export const listNotesQuery = paginationQuery.extend({
  q: z.string().trim().max(100).optional(),
  subject: z.string().trim().max(80).optional(),
  department: z.string().trim().max(80).optional(),
  course: z.string().trim().max(80).optional(),
  academicYear: z.string().trim().max(30).optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  fileType: z.string().trim().toLowerCase().max(10).optional(),
  uploaderType: z.enum(['all', 'student', 'teacher']).optional().default('all'),
  sort: z.enum(['newest', 'oldest', 'downloads', 'supported', 'rating']).optional().default('newest'),
});
export type ListNotesQuery = z.infer<typeof listNotesQuery>;

export const myUploadsQuery = paginationQuery.extend({
  status: z.enum(['all', 'published', 'private']).optional().default('all'),
  q: z.string().trim().max(100).optional(),
});
