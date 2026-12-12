// src/pd-log/pd-log.decorator.ts
import { SetMetadata } from '@nestjs/common';
import { PdOperation } from './pd-log.entity';

export const PD_LOG_KEY = 'pdLogOperation';

/** Позначає маршрут, успішне виконання якого фіксується в журналі операцій з персональними даними */
export const PdLog = (operation: PdOperation) =>
  SetMetadata(PD_LOG_KEY, operation);
