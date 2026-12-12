import { IsString, MinLength, MaxLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  username!: string;

  @IsString()
  @MinLength(1, { message: 'Введіть поточний пароль' })
  @MaxLength(128, { message: 'Поточний пароль: не більше 128 символів' })
  oldPassword!: string;

  @IsString()
  @MinLength(8, { message: 'Новий пароль має містити щонайменше 8 символів' })
  @MaxLength(128, { message: 'Новий пароль: не більше 128 символів' })
  newPassword!: string;
}
