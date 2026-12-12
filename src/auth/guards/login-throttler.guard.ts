// src/auth/guards/login-throttler.guard.ts
import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Обмеження кількості спроб входу (захист від підбору пароля).
 * Запити надходять через сервер Next.js з однієї IP-адреси, тому лічильник ведеться
 * за логіном: підбір пароля до одного облікового запису не блокує вхід іншим користувачам.
 */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    return username ? `login:${username}` : `ip:${req.ip}`;
  }
}
