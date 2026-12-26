import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { STATUS_CODES } from 'http';
import type { Request, Response } from 'express';

/** One error shape for every route. Unexpected details are logged, never returned. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly log = new Logger(ApiExceptionFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const statusCode = error instanceof HttpException ? error.getStatus() : 500;
    let message: unknown = 'Internal server error';
    if (error instanceof HttpException) {
      const body = error.getResponse();
      message = typeof body === 'string' ? body : (body as { message?: unknown }).message;
    } else {
      this.log.error(error instanceof Error ? error.stack : error);
    }
    http
      .getResponse<Response>()
      .status(statusCode)
      .json({
        statusCode,
        error: STATUS_CODES[statusCode],
        message: [message].flat(),
        path: http.getRequest<Request>().path,
      });
  }
}
