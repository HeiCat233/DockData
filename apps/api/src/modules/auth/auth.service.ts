import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { AuthUser, Role } from '@dock/contracts';
import { DatabaseService } from '../../shared/database.service';
import { verifyPassword } from '../../shared/password';
import { ApiError } from '../../shared/errors';

const SESSION_DAYS = 7;

@Injectable()
export class AuthService {
  constructor(private readonly db: DatabaseService) {}

  login(username: string, password: string): { user: AuthUser; token: string } {
    const row = this.db.get<{
      username: string;
      password_hash: string;
      role: string;
      display_name: string;
    }>('SELECT username, password_hash, role, display_name FROM users WHERE username = ?', [
      username,
    ]);
    if (!row || !verifyPassword(password, row.password_hash)) {
      throw new ApiError('INVALID_CREDENTIALS', '用户名或密码不正确', 401);
    }
    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
    this.db.run(
      'INSERT INTO sessions (token_hash, username, expires_at, created_at) VALUES (?, ?, ?, ?)',
      [tokenHash, row.username, expiresAt, new Date().toISOString()],
    );
    return {
      user: {
        username: row.username,
        role: row.role as Role,
        displayName: row.display_name,
      },
      token,
    };
  }

  logout(token: string | undefined): void {
    if (!token) return;
    const tokenHash = createHash('sha256').update(token).digest('hex');
    this.db.run('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
  }
}
