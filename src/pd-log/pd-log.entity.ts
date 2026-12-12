// src/pd-log/pd-log.entity.ts
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Види операцій з персональними даними студентів, що фіксуються в журналі
 * (п. 3.11 Типового порядку обробки персональних даних).
 */
export enum PdOperation {
  CREATE = 'CREATE', // збирання: додавання студента вручну
  IMPORT = 'IMPORT', // збирання: імпорт із файлу XLSX
  VIEW_LIST = 'VIEW_LIST', // перегляд списку студентів
  VIEW = 'VIEW', // перегляд картки студента
  UPDATE = 'UPDATE', // зміна персональних даних
  DELETE = 'DELETE', // видалення (виселення) студента
  EXPORT = 'EXPORT', // передача (копіювання) у файл звіту
}

/**
 * Журнал операцій з персональними даними. Записи не пов'язані зовнішніми ключами
 * з іншими таблицями, тому зберігаються і після видалення студента.
 */
@Entity({ name: 'personal_data_log' })
export class PersonalDataLog {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id!: string;

  @Index()
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  /** Обліковий запис, від імені якого виконано операцію */
  @Column({ type: 'varchar', length: 64 })
  username!: string;

  @Column({ type: 'enum', enum: PdOperation })
  operation!: PdOperation;

  /** Ідентифікатор студента для операцій з одним записом */
  @Column({ type: 'int', nullable: true })
  studentId!: number | null;

  /** Кількість записів для групових операцій (перегляд списку, імпорт, експорт) */
  @Column({ type: 'int', nullable: true })
  recordsCount!: number | null;
}
