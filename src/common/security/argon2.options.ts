// src/common/security/argon2.options.ts
import * as argon2 from 'argon2';

/**
 * Параметри хешування паролів Argon2id (RFC 9106).
 * Використовується мінімальна конфігурація, рекомендована OWASP Password Storage Cheat Sheet:
 * пам'ять 19 МіБ, 2 проходи, 1 потік. Вона зберігає стійкість до перебору і водночас дозволяє
 * обслуговувати одночасний вхід кількох користувачів у межах 0,1 CPU та 512 МБ ОЗП безкоштовного тарифу.
 */
export const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;
