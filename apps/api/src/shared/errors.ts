import { HttpException, HttpStatus } from '@nestjs/common';

export class ApiError extends HttpException {
  constructor(
    public readonly code: string | number,
    message: string,
    status: number = HttpStatus.BAD_REQUEST,
  ) {
    super({ code, message }, status);
  }
}

export function notFound(message: string): ApiError {
  return new ApiError('NOT_FOUND', message, HttpStatus.NOT_FOUND);
}

export function badRequest(message: string): ApiError {
  return new ApiError('BAD_REQUEST', message, HttpStatus.BAD_REQUEST);
}
