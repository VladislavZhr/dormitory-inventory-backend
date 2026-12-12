// src/audit/dto/request/create-audit.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601, Matches } from 'class-validator';

/** Дата, на яку адміністратор фіксує залишки складу (обирається у формі інвентаризації) */
export class CreateAuditDto {
  @ApiProperty({ example: '2026-12-10', description: 'Дата проведення інвентаризації (YYYY-MM-DD)' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Дата інвентаризації має бути у форматі РРРР-ММ-ДД' })
  @IsISO8601({ strict: true }, { message: 'Некоректна дата інвентаризації' })
  date!: string;
}
