import { z } from 'zod';
import { email, optionalText, otpCode, password } from './common';

const currentYear = new Date().getFullYear();

const base = {
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email,
  password,
  confirmPassword: z.string(),
  college: z.string().trim().min(2, 'College name is required').max(120),
  department: z.string().trim().min(2, 'Department is required').max(80),
};

const student = z.object({
  ...base,
  designation: z.literal('student'),
  course: z.string().trim().min(1, 'Class / course is required').max(80),
  academicYear: z.string().trim().min(1, 'Academic year is required').max(30),
  admissionYear: z.coerce.number().int().min(1990, 'Invalid admission year').max(currentYear + 1, 'Invalid admission year'),
});

const teacher = z.object({
  ...base,
  designation: z.literal('teacher'),
  position: z.string().trim().min(2, 'Designation / position is required').max(80),
  teachingExperience: z
    .union([z.literal(''), z.coerce.number().int().min(0).max(60)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? undefined : v)),
});

export const registerSchema = z
  .discriminatedUnion('designation', [student, teacher])
  .refine((d) => d.password === d.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });
export type RegisterInput = z.infer<typeof registerSchema>;

export const verifyOtpSchema = z.object({ email, otp: otpCode });
export const resendOtpSchema = z.object({
  email,
  purpose: z.enum(['verify-email', 'reset-password']).default('verify-email'),
});
export const loginSchema = z.object({ email, password: z.string().min(1, 'Password is required').max(72) });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z
  .object({ email, otp: otpCode, password, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  college: z.string().trim().min(2).max(120).optional(),
  department: z.string().trim().min(2).max(80).optional(),
  course: optionalText(80),
  academicYear: optionalText(30),
  admissionYear: z
    .union([z.literal(''), z.coerce.number().int().min(1990).max(currentYear + 1)])
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
  position: optionalText(80),
  teachingExperience: z
    .union([z.literal(''), z.coerce.number().int().min(0).max(60)])
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
  bio: z.string().trim().max(500).optional(),
});

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, 'Current password is required'), newPassword: password, confirmPassword: z.string() })
  .refine((d) => d.newPassword === d.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] })
  .refine((d) => d.newPassword !== d.currentPassword, { message: 'New password must be different', path: ['newPassword'] });
