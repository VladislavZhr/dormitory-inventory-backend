// src/pd-log/pd-log.service.ts
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';

import { PdOperation, PersonalDataLog } from './pd-log.entity';

const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000; // раз на добу

/**
 * Межа зберігання: записи зберігаються протягом року з моменту закінчення року,
 * в якому здійснено операцію (п. 3.11 Типового порядку). Отже, видаляються записи,
 * створені раніше 1 січня попереднього року.
 */
export function retentionBoundary(now: Date = new Date()): Date {
  return new Date(now.getFullYear() - 1, 0, 1);
}

@Injectable()
export class PdLogService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(PdLogService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(PersonalDataLog)
    private readonly repo: Repository<PersonalDataLog>,
  ) {}

  async record(entry: {
    username: string;
    operation: PdOperation;
    studentId?: number | null;
    recordsCount?: number | null;
  }): Promise<void> {
    await this.repo.insert({
      username: entry.username,
      operation: entry.operation,
      studentId: entry.studentId ?? null,
      recordsCount: entry.recordsCount ?? null,
    });
  }

  /** Видаляє записи, строк зберігання яких минув; повертає кількість видалених записів */
  async cleanup(now: Date = new Date()): Promise<number> {
    const res = await this.repo.delete({
      createdAt: LessThan(retentionBoundary(now)),
    });
    const removed = res.affected ?? 0;
    if (removed > 0)
      this.logger.log(
        `Видалено записів журналу з минулим строком зберігання: ${removed}`,
      );
    return removed;
  }

  // Очищення під час запуску сервера (зокрема після пробудження на безкоштовному тарифі) і далі раз на добу
  onApplicationBootstrap(): void {
    const run = (): void => {
      this.cleanup().catch((e: unknown) =>
        this.logger.error(`Помилка очищення журналу: ${String(e)}`),
      );
    };
    run();
    this.timer = setInterval(run, CLEANUP_INTERVAL_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
