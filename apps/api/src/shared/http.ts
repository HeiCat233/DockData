import {
  ArgumentsHost,
  CallHandler,
  Catch,
  ExceptionFilter,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((data) => ({ data: data === undefined ? null : data })));
  }
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: string | number = 'INTERNAL_ERROR';
    let message = '服务暂时不可用，请稍后重试';
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const response = exception.getResponse() as
        | { code?: string | number; message?: string | string[]; details?: unknown }
        | string;
      if (typeof response === 'string') {
        message = response;
      } else {
        code = response.code ?? status;
        const rawMessage = response.message;
        if (Array.isArray(rawMessage)) {
          message = rawMessage.join('；');
        } else if (typeof rawMessage === 'string') {
          message = rawMessage;
        } else {
          message = exception.message;
        }
        details = response.details;
      }
    } else if (exception instanceof Error) {
      console.error('[api-error]', exception);
    }

    reply.status(status).send({
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    });
  }
}
