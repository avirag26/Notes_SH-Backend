export const DESIGNATIONS = ['student', 'teacher'] as const;
export type Designation = (typeof DESIGNATIONS)[number];

export const ROLES = ['user', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** published = visible to everyone, private = owner only, deleted = soft-deleted (file removed). */
export const NOTE_STATUSES = ['published', 'private', 'deleted'] as const;
export type NoteStatus = (typeof NOTE_STATUSES)[number];

export const PAYMENT_STATUSES = ['PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'EXPIRED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const OTP_PURPOSES = ['verify-email', 'reset-password'] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

export const OTP = {
  LENGTH: 6,
  TTL_MS: 5 * 60 * 1000,
  RESEND_COOLDOWN_MS: 60 * 1000,
  MAX_ATTEMPTS: 5,
} as const;

/** Mock payments: one virtual chocolate always costs ₹10. The client never decides prices. */
export const CHOCOLATE = {
  UNIT_PRICE_INR: 10,
  MIN_QUANTITY: 1,
  MAX_QUANTITY: 100,
  PRESETS: [1, 2, 3, 5, 10],
  PENDING_TTL_MS: 15 * 60 * 1000,
} as const;

export const UPLOAD = {
  MAX_FILE_SIZE: 20 * 1024 * 1024,
  MAX_AVATAR_SIZE: 2 * 1024 * 1024,
  /** extension -> MIME types browsers commonly report for it. */
  ALLOWED: {
    pdf: ['application/pdf'],
    doc: ['application/msword', 'application/octet-stream'],
    docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'application/octet-stream'],
    ppt: ['application/vnd.ms-powerpoint', 'application/octet-stream'],
    pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip', 'application/octet-stream'],
    xls: ['application/vnd.ms-excel', 'application/octet-stream'],
    xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip', 'application/octet-stream'],
    txt: ['text/plain'],
    jpg: ['image/jpeg'],
    jpeg: ['image/jpeg'],
    png: ['image/png'],
  } as Record<string, string[]>,
  AVATAR_ALLOWED: { jpg: ['image/jpeg'], jpeg: ['image/jpeg'], png: ['image/png'], webp: ['image/webp'] } as Record<string, string[]>,
} as const;

/** Canonical MIME type each extension is served with (the client-supplied type is never echoed back). */
export const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain; charset=utf-8',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** Types the browser can render inline for previews. */
export const PREVIEWABLE_EXTS = ['pdf', 'txt', 'jpg', 'jpeg', 'png'];
