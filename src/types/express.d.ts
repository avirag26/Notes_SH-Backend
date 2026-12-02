import type { Designation, Role } from '../config/constants';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  designation: Designation;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
