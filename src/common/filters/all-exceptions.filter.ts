import {
  ArgumentsHost,
  Catch,
  ConflictException,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import {
  isRecordNotFoundError,
  isUniqueConstraintError,
} from '../../prisma/prisma-errors';

export interface ErrorResponseBody {
  statusCode: number;
  error: string;
  message: string | string[];
  requestId?: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const httpException = this.toHttpException(exception);
    const statusCode = httpException.getStatus();

    if (statusCode >= 500) {
      this.logger.error(exception);
    }

    const body: ErrorResponseBody = {
      statusCode,
      error: HttpStatus[statusCode] ?? 'ERROR',
      message: this.extractMessage(httpException),
      requestId: typeof request.id === 'string' ? request.id : undefined,
    };

    response.status(statusCode).json(body);
  }

  private toHttpException(exception: unknown): HttpException {
    if (exception instanceof HttpException) return exception;
    if (isUniqueConstraintError(exception)) {
      return new ConflictException('This resource already exists.');
    }
    if (isRecordNotFoundError(exception)) return new NotFoundException();
    return new InternalServerErrorException();
  }

  private extractMessage(exception: HttpException): string | string[] {
    const response = exception.getResponse();
    if (typeof response === 'string') return response;

    const { message } = response as { message?: string | string[] };
    return message ?? exception.message;
  }
}
