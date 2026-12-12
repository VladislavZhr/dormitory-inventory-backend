// src/pd-log/pd-log.interceptor.ts
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, from } from 'rxjs';
import { concatMap, map } from 'rxjs/operators';

import { PD_LOG_KEY } from './pd-log.decorator';
import { PdOperation } from './pd-log.entity';
import { PdLogService } from './pd-log.service';

type LoggedRequest = {
  user?: { username?: string };
  params?: Record<string, string | undefined>;
};

/**
 * Глобальний перехоплювач: після успішного виконання позначеного маршруту
 * записує операцію з персональними даними до журналу. Невдалі запити не фіксуються.
 */
@Injectable()
export class PdLogInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly pdLog: PdLogService,
  ) {}

  intercept(
    ctx: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<unknown> {
    const operation = this.reflector.get<PdOperation | undefined>(
      PD_LOG_KEY,
      ctx.getHandler(),
    );
    if (!operation) return next.handle();

    const req = ctx.switchToHttp().getRequest<LoggedRequest>();
    const username = req.user?.username ?? 'unknown';
    const idParam = Number(req.params?.id);
    const paramId = Number.isInteger(idParam) && idParam > 0 ? idParam : null;

    return next.handle().pipe(
      concatMap((body: unknown) =>
        from(
          this.pdLog.record({
            username,
            operation,
            studentId: paramId ?? createdStudentId(operation, body),
            recordsCount: countRecords(operation, body),
          }),
        ).pipe(map(() => body)),
      ),
    );
  }
}

/** Для додавання студента ідентифікатор відомий лише з відповіді: { data: { id } } */
function createdStudentId(
  operation: PdOperation,
  body: unknown,
): number | null {
  if (
    operation !== PdOperation.CREATE ||
    typeof body !== 'object' ||
    body === null
  )
    return null;
  const id = (body as { data?: { id?: unknown } }).data?.id;
  return typeof id === 'number' ? id : null;
}

function countRecords(operation: PdOperation, body: unknown): number | null {
  if (operation === PdOperation.VIEW_LIST && Array.isArray(body))
    return body.length;
  if (
    operation === PdOperation.IMPORT &&
    typeof body === 'object' &&
    body !== null
  ) {
    const inserted = (body as { inserted?: unknown }).inserted;
    return typeof inserted === 'number' ? inserted : null;
  }
  return null;
}
