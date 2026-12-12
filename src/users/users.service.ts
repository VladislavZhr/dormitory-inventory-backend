import { BadRequestException } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { UsersRepository } from './users.repository';
import * as argon2 from 'argon2';
import { EntityNotFoundException } from '../common/errors/exceptions';
import { ARGON2_OPTIONS } from '../common/security/argon2.options';

@Injectable()
export class UsersService {
  constructor(private readonly userRepo: UsersRepository) {}

  async create(dto: any) {
    const existing = await this.userRepo.findByUsername(dto.username);
    if (existing) throw new Error('USER_ALREADY_EXISTS');
    const passwordHash = await argon2.hash(dto.password, ARGON2_OPTIONS);
    const saved = await this.userRepo.createAndSave({
      username: dto.username,
      passwordHash,
    });
    const { passwordHash: _, ...safe } = saved;
    return safe;
  }

  async validatePassword(username: string, plain: string) {
    const user = await this.userRepo.findByUsername(username);
    if (!user) {
      // Неіснуючий логін дає ту саму відповідь 401, що й невірний пароль, і займає порівнянний час,
      // щоб за відповіддю не можна було з'ясувати, які облікові записи існують.
      await argon2.hash(plain, ARGON2_OPTIONS);
      return null;
    }
    const ok = await argon2.verify(user.passwordHash, plain);
    if (!ok) return null;
    // Хеш, створений з попередніми параметрами, перераховується з актуальними під час успішного входу
    if (argon2.needsRehash(user.passwordHash, ARGON2_OPTIONS)) {
      await this.userRepo.updatePassword(user.id, await argon2.hash(plain, ARGON2_OPTIONS));
    }
    return user;
  }

  async findByUsername(username: string) {
    const user = await this.userRepo.findByUsername(username);
    if (!user) throw new EntityNotFoundException('USER');
    const { passwordHash: _, ...safe } = user;
    return safe;
  }

  async changePassword(username: string, oldPassword: string, newPassword: string) {
    const user = await this.userRepo.findByUsername(username);
    if (!user) throw new EntityNotFoundException('USER');

    const ok = await argon2.verify(user.passwordHash, oldPassword);
    if (!ok) throw new BadRequestException('Невірний поточний пароль');

    const newHash = await argon2.hash(newPassword, ARGON2_OPTIONS);
    await this.userRepo.updatePassword(user.id, newHash);

    return { message: 'Password updated successfully' };
  }
}
