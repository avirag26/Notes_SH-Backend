export type { AuthUser } from './express';

export interface AccessTokenPayload {
  sub: string;
  role: string;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  ver: number;
  type: 'refresh';
}
