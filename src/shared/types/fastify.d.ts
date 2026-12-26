import type { AccountAccess } from '../application/ports/account-access.repository';

export interface RequestUser extends Pick<
  AccountAccess,
  'isAdmin' | 'permissions'
> {
  userId: string;
  sessionId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: RequestUser;
    cookies?: Record<string, string | undefined>;
  }
}
