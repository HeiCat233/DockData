import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthUser } from '@dock/contracts';
import { AuthService } from './auth.service';
import { LoginDto } from './login.dto';
import { clearSessionCookie, parseCookies, serializeSessionCookie } from '../../shared/cookies';

type AuthedRequest = FastifyRequest & { user?: AuthUser };

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('auth/login')
  login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): { user: AuthUser } {
    const result = this.authService.login(body.username, body.password);
    const secure = process.env.COOKIE_SECURE === 'true';
    reply.header('Set-Cookie', serializeSessionCookie(result.token, 7 * 86400, secure));
    return { user: result.user };
  }

  @Post('auth/logout')
  logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): { ok: boolean } {
    const token = parseCookies(request.headers.cookie).sid;
    this.authService.logout(token);
    reply.header('Set-Cookie', clearSessionCookie(process.env.COOKIE_SECURE === 'true'));
    return { ok: true };
  }

  @Get('auth/me')
  me(@Req() request: AuthedRequest): { user: AuthUser | null } {
    return { user: request.user ?? null };
  }
}
