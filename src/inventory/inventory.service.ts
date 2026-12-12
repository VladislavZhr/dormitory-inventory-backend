// src/inventory/inventories.service.ts
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { UpsertStockDto } from './dto/request/upsert-stock.dto';
import { IssueItemDto } from './dto/request/issue-item.dto';
import { ReturnItemDto } from './dto/request/return-item.dto';
import { InventoryKind } from './entities/InventoryKind';
import { InventoryStock } from './entities/inventory.entities';
import { StudentInventory } from './entities/student-inventory.entity';
import ExcelJS from 'exceljs';

import { HostelRepository } from './repository/StockRepository.repository';
import { StudentInventoryRepository } from './repository/StudentInventoryRepo.repository';
import { Student } from '../students/entities/student.entity';
import { labelInventoryKind } from './util/inventory-kind.map';

/** Обмеження експорту (п. 4.5.2 ТЗ) */
export const EXPORT_MAX_STUDENTS = 2000;
export const EXPORT_MAX_FILE_BYTES = 4 * 1024 * 1024;

@Injectable()
export class InventoriesService {
  constructor(
    private readonly stockRepo: HostelRepository,
    private readonly studInvRepo: StudentInventoryRepository,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  /** Кількість виду інвентарю, що зараз видана студентам (у межах транзакції) */
  private async issuedQty(m: EntityManager, kind: InventoryKind): Promise<number> {
    const raw = await m
      .getRepository(StudentInventory)
      .createQueryBuilder('a')
      .select('COALESCE(SUM(a.quantity), 0)', 'qty')
      .where('a.kind = :kind AND a.returnedAt IS NULL', { kind })
      .getRawOne<{ qty: string }>();
    return Number(raw?.qty ?? 0);
  }

  /** Блокує рядок складу до кінця транзакції (послідовне виконання операцій з одним видом) */
  private lockStock(m: EntityManager, kind: InventoryKind): Promise<InventoryStock | null> {
    return m.getRepository(InventoryStock).findOne({
      where: { kind },
      lock: { mode: 'pessimistic_write' },
    });
  }

  // === Склад ===
  /** Додавання виду інвентарю або коригування його загальної кількості */
  upsertStock(dto: UpsertStockDto): Promise<InventoryStock> {
    return this.dataSource.transaction(async (m) => {
      const repo = m.getRepository(InventoryStock);
      const existing = await this.lockStock(m, dto.kind);
      const issued = await this.issuedQty(m, dto.kind);
      if (dto.total < issued) {
        throw new BadRequestException(
          `Загальна кількість не може бути меншою за видану студентам (${issued} од.)`,
        );
      }
      if (existing) {
        existing.total = dto.total;
        return repo.save(existing);
      }
      return repo.save(repo.create(dto));
    });
  }

  /** Видалення виду інвентарю зі складу (лише якщо жодна одиниця не видана) */
  async deleteStock(kind: InventoryKind): Promise<{ kind: InventoryKind }> {
    return this.dataSource.transaction(async (m) => {
      const existing = await this.lockStock(m, kind);
      if (!existing) throw new NotFoundException('Інвентар цього виду на складі не знайдено');
      const issued = await this.issuedQty(m, kind);
      if (issued > 0) {
        throw new ConflictException(
          `Неможливо видалити: ${issued} од. цього інвентарю видано студентам`,
        );
      }
      await m.getRepository(InventoryStock).delete({ id: existing.id });
      return { kind };
    });
  }

  async listStock(): Promise<Array<{ kind: InventoryKind; total: number; available: number }>> {
    const [stocks, activeGrouped] = await Promise.all([
      this.stockRepo.findAll(),
      this.studInvRepo.getActiveQtyGrouped(),
    ]);
    const activeMap = new Map(activeGrouped.map(r => [r.kind, r.qty]));
    return stocks.map(s => ({
      kind: s.kind,
      total: s.total,
      available: s.total - (activeMap.get(s.kind) ?? 0),
    }));
  }

  /** ВИДАЧА */
  async issue(dto: IssueItemDto): Promise<StudentInventory> {
    return this.dataSource.transaction(async (m) => {
      const sRepo = this.studInvRepo.withManager(m);

      const student = await m.getRepository(Student).findOneByOrFail({
        id: Number(dto.studentId),
      });

      // Перевірка залишку на складі (ТЗ: не можна видати більше, ніж є в наявності).
      // Рядок складу блокується до кінця транзакції, щоб паралельні видачі не перевищили залишок.
      const stock = await this.lockStock(m, dto.kind);
      const available = (stock?.total ?? 0) - (await this.issuedQty(m, dto.kind));
      if (dto.quantity > available) {
        throw new BadRequestException(
          `Недостатньо інвентарю на складі: доступно ${Math.max(available, 0)} од.`,
        );
      }

      // Збільшуємо кількість для студента або створюємо новий запис
      const updated = await sRepo.incrementForStudent(
        student,
        dto.kind,
        dto.quantity,
      );

      return updated;
    });
  }

  /**
   * Будує .xlsx з переліком студентів, у яких є активні позиції.
   * Кожний рядок — (студент, вид, кількість).
   */
  async exportAssignedXlsx(): Promise<Buffer> {
    const rows = await this.studInvRepo.listActiveAssignmentsFlat();
    // rows: { studentId, fullName, roomNumber, faculty, studyGroup, kind, quantity }[]

    // 1) Збираємо унікальні види інвентарю (для стовпців зведеної таблиці)
    const kinds: string[] = Array.from(
      new Set(rows.map(r => String(r.kind)))
    ).sort();

    // 2) Групуємо по студентові
    type PivotRow = {
      studentId: number | string;
      fullName: string;
      roomNumber: string | number | null;
      faculty: string | null;
      studyGroup: string | null;
      byKind: Record<string, number>;
    };

    const byStudent = new Map<string | number, PivotRow>();

    for (const r of rows) {
      const key = r.studentId;
      let bucket = byStudent.get(key);
      if (!bucket) {
        bucket = {
          studentId: r.studentId,
          fullName: r.fullName,
          roomNumber: r.roomNumber,
          faculty: r.faculty,
          studyGroup: r.studyGroup,
          byKind: {},
        };
        byStudent.set(key, bucket);
      }
      // Накопичуємо кількість лише для реально виданих позицій
      bucket.byKind[String(r.kind)] =
        (bucket.byKind[String(r.kind)] ?? 0) + Number(r.quantity ?? 0);
    }

    // Обмеження вихідних даних (п. 4.5.2 ТЗ): не більше 2000 студентів у звіті
    if (byStudent.size > EXPORT_MAX_STUDENTS) {
      throw new BadRequestException(
        `Перевищено допустиму кількість записів у звіті: ${byStudent.size} (максимум ${EXPORT_MAX_STUDENTS})`,
      );
    }

    // 3) Будуємо Excel
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Assigned (Pivot)');

    // Шапка: базові поля + всі види інвентарю
    const header = [
      'ID студента',
      'ПІБ',
      'Кімната',
      'Факультет',
      'Група',
      ...kinds.map(k => labelInventoryKind(k)),
    ];
    ws.addRow(header);
    ws.getRow(1).font = { bold: true };

    // 4) Рядки
    for (const r of byStudent.values()) {
      // Якщо студент не має певного інвентарю — комірка буде порожньою
      const kindCells = kinds.map(k =>
        r.byKind[k] !== undefined ? r.byKind[k] : ''
      );
      ws.addRow([
        r.studentId,
        r.fullName,
        r.roomNumber ?? '',
        r.faculty ?? '',
        r.studyGroup ?? '',
        ...kindCells,
      ]);
    }

    // 5) Автопідгін ширини
    const colCount = ws.columnCount;
    for (let i = 1; i <= colCount; i++) {
      const col = ws.getColumn(i);
      let max = 12;
      col.eachCell({ includeEmpty: false }, cell => {
        const v = cell.value as unknown;
        let s = '';
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          s = String(v);
        } else if (v instanceof Date) {
          s = v.toISOString();
        } else if (v && typeof v === 'object' && 'text' in (v as any)) {
          s = String((v as any).text ?? '');
        }
        max = Math.max(max, s.length + 2);
      });
      col.width = Math.min(max, 40);
    }

    // 6) Генеруємо буфер
    const out = await wb.xlsx.writeBuffer();
    const buf = out instanceof Buffer ? out : Buffer.from(new Uint8Array(out as ArrayBuffer));
    if (buf.length > EXPORT_MAX_FILE_BYTES) {
      throw new BadRequestException('Розмір файлу звіту перевищує допустимі 4 МіБ');
    }
    return buf;
  }

  /** ПОВЕРНЕННЯ */
  async return(dto: ReturnItemDto): Promise<StudentInventory | { closed: true }> {
    return this.dataSource.transaction(async (m) => {
      const sRepo = this.studInvRepo.withManager(m);

      const student = await m.getRepository(Student).findOneByOrFail({
        id: Number(dto.studentId),
      });

      // Блокуємо рядок складу, щоб паралельні операції з цим видом виконувались послідовно
      await this.lockStock(m, dto.kind);

      // Дістаємо активну позицію (якщо нема — помилка)
      const active = await sRepo.findActiveByStudentAndKind(
        dto.studentId,
        dto.kind,
      );
      if (!active) throw new BadRequestException('У студента немає виданого інвентарю цього виду');

      // Повернути більше, ніж видано, не можна (п. 4.2 ТЗ)
      if (dto.quantity && dto.quantity > active.quantity) {
        throw new BadRequestException(
          `Неможливо повернути більше, ніж видано: у студента ${active.quantity} од.`,
        );
      }

      // Якщо повертається вся кількість — закриваємо запис
      const result = await sRepo.returnForStudent(
        dto.studentId,
        dto.kind,
        dto.quantity ?? null,
      );

      return result;
    });
  }

  // === Допоміжне — активні позиції студента ===
  listStudentItems(studentId: string): Promise<StudentInventory[]> {
    return this.studInvRepo.findActiveByStudent(studentId);
  }
}
