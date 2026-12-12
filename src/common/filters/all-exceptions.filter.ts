import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { EntityNotFoundError, QueryFailedError } from 'typeorm';
import { AppException } from '../errors/app.exception';
import type { ErrorPayload } from '../errors/error-payload';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    // Ідентифікатор запиту: береться із заголовка X-Request-Id (якщо клієнт його передав
    // у допустимому форматі) або генерується як UUID v4; повертається у тілі та заголовку відповіді
    const incomingId = req.headers['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && /^[\w-]{8,64}$/.test(incomingId) ? incomingId : randomUUID();
    const timestamp = new Date().toISOString();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let payload: ErrorPayload;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      payload = exception.toPayload({
        path: req.url,
        method: req.method,
        timestamp,
        requestId,
      });
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const resp = exception.getResponse();
      const raw =
        typeof resp === 'string'
          ? resp
          : (resp as any)?.message ?? exception.message ?? 'Помилка обробки запиту';
      const isValidation = Array.isArray(raw);
      let errorText = isValidation ? raw.join('; ') : String(raw);
      if (status === HttpStatus.PAYLOAD_TOO_LARGE) {
        errorText = 'Розмір файлу перевищує допустимі 4 МіБ (4 194 304 байти)';
      } else if (status === HttpStatus.TOO_MANY_REQUESTS) {
        errorText = 'Забагато спроб входу. Повторіть спробу через хвилину.';
      }

      payload = {
        message: {
          // Код помилки: для валідації DTO – VALIDATION_ERROR, інакше назва HTTP-статусу (BAD_REQUEST, NOT_FOUND тощо)
          msgId: isValidation ? 'VALIDATION_ERROR' : (HttpStatus[status] ?? 'HTTP_EXCEPTION'),
          errorCode: String(status),
          errorText,
        },
        statusCode: status,
        path: req.url,
        method: req.method,
        timestamp,
        requestId,
        details: isValidation ? raw : undefined,
      };
    } else if (exception instanceof EntityNotFoundError) {
      status = HttpStatus.NOT_FOUND;
      payload = {
        message: { msgId: 'NOT_FOUND', errorCode: '404', errorText: 'Запис не знайдено' },
        statusCode: status,
        path: req.url,
        method: req.method,
        timestamp,
        requestId,
      };
    } else if (exception instanceof QueryFailedError && (exception as any).driverError?.code === '23505') {
      // Порушення унікальності на рівні БД
      status = HttpStatus.CONFLICT;
      payload = {
        message: { msgId: 'CONFLICT', errorCode: '409', errorText: 'Запис із такими даними вже існує' },
        statusCode: status,
        path: req.url,
        method: req.method,
        timestamp,
        requestId,
      };
    } else {
      // Непередбачена помилка: користувачу – загальне повідомлення без технічних деталей
      const err = exception as Error;
      payload = {
        message: {
          msgId: 'INTERNAL_ERROR',
          errorCode: String(HttpStatus.INTERNAL_SERVER_ERROR),
          errorText: 'Внутрішня помилка сервера. Спробуйте пізніше.',
        },
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        path: req.url,
        method: req.method,
        timestamp,
        requestId,
        details: process.env.NODE_ENV !== 'production' ? { stack: err?.stack } : undefined,
      };
      status = HttpStatus.INTERNAL_SERVER_ERROR;
    }

    this.logger.error(
      { requestId, path: req.url, method: req.method, status, exception },
      `Handled exception: ${payload.message.msgId}`,
    );

    res.setHeader('X-Request-Id', requestId);
    res.status(status).json(payload);
  }
}
