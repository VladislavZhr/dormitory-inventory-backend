// src/students/students.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';

import { StudentsService } from './service/students.service';
import { ImportStudentService } from './service/importStudentService.service';

import { CreateStudentDto } from './dto/request/create-student.dto';
import { UpdateStudentDto } from './dto/request/UpdateStudentDto';

import { StudentDto } from './dto/responses/student.dto';
import { CreateStudentResponseDto } from './dto/responses/create-student.response';
import { UpdateStudentResponseDto } from './dto/responses/update-student.response';
import { DeleteStudentResponseDto } from './dto/responses/delete-student.response';
import { ImportReportDto } from './dto/responses/import-report.dto';

import { PdLog } from '../pd-log/pd-log.decorator';
import { PdOperation } from '../pd-log/pd-log.entity';

/** Обмеження імпорту згідно з п. 4.5.1 ТЗ */
export const IMPORT_MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 МіБ (4 194 304 байти)

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function xlsxFileFilter(_req: any, file: Express.Multer.File, cb: Function) {
  // Допустимий лише формат XLSX: перевіряємо і MIME-тип, і розширення файлу
  const ok =
    /\.xlsx$/i.test(file.originalname ?? '') &&
    [XLSX_MIME, 'application/octet-stream', 'application/zip'].includes(file.mimetype);
  cb(ok ? null : new BadRequestException('Допустимий формат файлу – XLSX'), ok);
}

@ApiTags('students')
@Controller('students')
export class StudentsController {
  constructor(
    private readonly studService: StudentsService,
    private readonly importService: ImportStudentService,
  ) {}

  // === Create ===
  @Post('add')
  @PdLog(PdOperation.CREATE)
  @ApiOperation({
    summary: 'Створити студента',
    description:
      'Додає нового студента. Поля повинні бути унікальні разом (ПІБ, кімната, факультет, курс, група).',
  })
  @ApiCreatedResponse({
    description: 'Створений студент',
    type: CreateStudentResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Валідаційна помилка або дублікати' })
  async addNewStudent(@Body() dto: CreateStudentDto): Promise<CreateStudentResponseDto> {
    const newStudent = await this.studService.addNewStudent(dto);
    return { message: 'Student created', data: newStudent as unknown as StudentDto };
  }

  // === Read all ===
  @Get('get-all')
  @PdLog(PdOperation.VIEW_LIST)
  @ApiOperation({ summary: 'Отримати всіх студентів' })
  @ApiOkResponse({
    description: 'Масив студентів',
    type: StudentDto,
    isArray: true,
  })
  getAllStudents(): Promise<StudentDto[]> {
    return this.studService.getAllStudents() as unknown as Promise<StudentDto[]>;
  }

  // === Read by id ===
  @Get(':id')
  @PdLog(PdOperation.VIEW)
  @ApiOperation({ summary: 'Отримати студента за ID' })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiOkResponse({ description: 'Студент', type: StudentDto })
  get(@Param('id', ParseIntPipe) id: number): Promise<StudentDto> {
    return this.studService.getStudentById(id) as unknown as Promise<StudentDto>;
  }

  // === Update ===
  @Patch(':id')
  @PdLog(PdOperation.UPDATE)
  @ApiOperation({ summary: 'Оновити дані студента' })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiOkResponse({
    description: 'Оновлений студент',
    type: UpdateStudentResponseDto,
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStudentDto,
  ): Promise<UpdateStudentResponseDto> {
    const updated = await this.studService.updateStudent(id, dto);
    return {
      message: `Student with id ${id} updated successfully.`,
      data: updated as unknown as StudentDto,
    };
  }

  // === Delete ===
  @Delete(':id')
  @PdLog(PdOperation.DELETE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Видалити студента' })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiOkResponse({
    description: 'Підтвердження видалення',
    type: DeleteStudentResponseDto,
  })
  async delete(@Param('id', ParseIntPipe) id: number): Promise<DeleteStudentResponseDto> {
    const deletedId = await this.studService.deleteStudent(id);
    return { message: `Student with id ${deletedId} deleted successfully.` };
  }

  // === Export mark ===
  /** Фіксує в журналі формування арматурного списку студента, який створюється в браузері */
  @Post(':id/export-log')
  @HttpCode(HttpStatus.NO_CONTENT)
  @PdLog(PdOperation.EXPORT)
  @ApiOperation({ summary: 'Зафіксувати експорт арматурного списку студента в журналі операцій з персональними даними' })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  async markExport(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.studService.getStudentById(id); // 404, якщо студента не існує
  }

  // === Import from file ===
  @Post('import')
  @PdLog(PdOperation.IMPORT)
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: IMPORT_MAX_FILE_BYTES, files: 1 },
      fileFilter: xlsxFileFilter,
    }),
  )
  @ApiOperation({
    summary: 'Імпорт студентів з файлу XLSX',
    description:
      'Приймає один файл XLSX до 4 МіБ і до 2000 записів (опрацьовується перший аркуш). Обов’язкові стовпці: «ПІБ», «Номер кімнати», «Факультет», «Навчальна група». Повертає звіт імпорту.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Файл XLSX з переліком студентів',
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @ApiOkResponse({
    description: 'Звіт імпорту',
    type: ImportReportDto,
  })
  @ApiBadRequestResponse({ description: 'Неприпустимий формат, структура або кількість записів' })
  async importStudents(
    @UploadedFile() file: Express.Multer.File,
  ): Promise<ImportReportDto> {
    const report = await this.importService.importStudentsFromFile(file);
    // очікуємо, що сервіс повертає { processed, created, updated, skipped, errors? }
    return { message: 'Import finished', ...report };
  }
}
