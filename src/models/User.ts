import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { DESIGNATIONS, ROLES } from '../config/constants';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    designation: { type: String, enum: DESIGNATIONS, required: true },
    college: { type: String, required: true, trim: true, maxlength: 120 },
    department: { type: String, required: true, trim: true, maxlength: 80 },
    // Student fields
    course: { type: String, trim: true, maxlength: 80 },
    academicYear: { type: String, trim: true, maxlength: 30 },
    admissionYear: { type: Number, min: 1950, max: 2100 },
    // Teacher fields
    position: { type: String, trim: true, maxlength: 80 },
    teachingExperience: { type: Number, min: 0, max: 60 },
    profileImage: { type: String, default: '' },
    bio: { type: String, trim: true, maxlength: 500, default: '' },
    isEmailVerified: { type: Boolean, default: false },
    role: { type: String, enum: ROLES, default: 'user' },
    // Simulated balances only; there is no payout functionality.
    chocolateBalance: { type: Number, default: 0, min: 0 },
    totalEarnings: { type: Number, default: 0, min: 0 },
    /** Incremented on logout / password change to revoke outstanding refresh tokens. */
    tokenVersion: { type: Number, default: 0, select: false },
    lastLoginAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.password;
        delete ret.tokenVersion;
        delete ret.__v;
        return ret;
      },
    },
  },
);

userSchema.index({ designation: 1, department: 1 });
userSchema.index({ chocolateBalance: -1 });

export type User = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<User>;
export const UserModel = model('User', userSchema);

/** Shape exposed on public creator pages (never email or balances that aren't public). */
export const PUBLIC_USER_FIELDS =
  'name designation college department course academicYear position teachingExperience profileImage bio chocolateBalance createdAt';
