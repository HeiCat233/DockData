import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { createHash } from 'node:crypto';
import type { AuthUser, Role } from '@dock/contracts';
import { DatabaseService } from './database.service';
import { parseCookies } from './cookies';
import { ApiError } from './errors';
import { ROLES_KEY } from './roles.decorator';

type AuthedRequest = FastifyRequest & { user?: AuthUser };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly db: DatabaseService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const token = parseCookies(request.headers.cookie).sid;
    if (token) {
      const user = this.resolveUser(token);
      if (user) request.user = user;
    }

    const requiredRole = this.reflector.getAllAndOverride<Role | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRole) return true;
    if (!request.user) {
      throw new ApiError('UNAUTHORIZED', '请先登录', HttpStatus.UNAUTHORIZED);
    }
    if (request.user.role !== requiredRole) {
      throw new ApiError('FORBIDDEN', '当前账号没有执行该操作的权限', HttpStatus.FORBIDDEN);
    }
    return true;
  }

  private resolveUser(token: string): AuthUser | null {
    const hash = createHash('sha256').update(token).digest('hex');
    const row = this.db.get<{
      username: string;
      role: string;
      display_name: string;
      expires_at: string;
    }>(
      `SELECT u.username, u.role, u.display_name, s.expires_at
       FROM sessions s JOIN users u ON u.username = s.username
       WHERE s.token_hash = ?`,
      [hash],
    );
    if (!row || row.expires_at < new Date().toISOString()) return null;
    return {
      username: row.username,
      role: row.role as Role,
      displayName: row.display_name,
    };
  }
}
