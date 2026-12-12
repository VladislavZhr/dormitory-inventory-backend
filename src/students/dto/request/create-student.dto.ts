// src/students/dto/create-student.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateStudentDto {
  @ApiProperty({ example: 'Іваненко Іван Іванович', minLength: 6, maxLength: 255 })
  @IsString() @IsNotEmpty({ message: 'ПІБ: поле обов’язкове' })
  @MinLength(6, { message: 'ПІБ: щонайменше 6 символи' })
  @MaxLength(255, { message: 'ПІБ: не більше 255 символів' })
  fullName!: string;

  @ApiProperty({ example: 'A-212', minLength: 3, maxLength: 10 })
  @IsString() @IsNotEmpty({ message: 'Номер кімнати: поле обов’язкове' })
  @MinLength(3, { message: 'Номер кімнати: щонайменше 3 символи' })
  @MaxLength(10, { message: 'Номер кімнати: не більше 10 символів' })
  roomNumber!: string;

  @ApiProperty({ example: 'ФІОТ', minLength: 2, maxLength: 20 })
  @IsString() @IsNotEmpty({ message: 'Факультет: поле обов’язкове' })
  @MinLength(2, { message: 'Факультет: щонайменше 2 символи' })
  @MaxLength(20, { message: 'Факультет: не більше 20 символів' })
  faculty!: string;

  // @ApiProperty({ example: 2 })
  // @IsNotEmpty() @IsNumber()
  // course!: number;

  @ApiProperty({ example: 'КП-12', minLength: 2, maxLength: 20 })
  @IsString() @IsNotEmpty({ message: 'Навчальна група: поле обов’язкове' })
  @MinLength(2, { message: 'Навчальна група: щонайменше 2 символи' })
  @MaxLength(20, { message: 'Навчальна група: не більше 20 символів' })
  studyGroup!: string;
}
