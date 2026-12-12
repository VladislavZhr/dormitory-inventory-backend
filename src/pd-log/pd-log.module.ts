// src/pd-log/pd-log.module.ts
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';

import { PersonalDataLog } from './pd-log.entity';
import { PdLogService } from './pd-log.service';
import { PdLogInterceptor } from './pd-log.interceptor';

@Module({
  imports: [TypeOrmModule.forFeature([PersonalDataLog])],
  providers: [
    PdLogService,
    { provide: APP_INTERCEPTOR, useClass: PdLogInterceptor },
  ],
  exports: [PdLogService],
})
export class PdLogModule {}
