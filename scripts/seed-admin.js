// Створює першого користувача (адміністратора) для локального запуску.
// POST /api/users захищений JWT, тому першого користувача без цього скрипта не створити.
// Чекає, поки API створить таблицю users (TypeORM synchronize), і додає користувача, якщо його ще немає.
const { Client } = require('pg');
const argon2 = require('argon2');

const db = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
};
const username = process.env.ADMIN_USERNAME;
const password = process.env.ADMIN_PASSWORD;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!username || !password) throw new Error('ADMIN_USERNAME / ADMIN_PASSWORD не задані');
  for (let attempt = 1; attempt <= 60; attempt++) {
    const client = new Client(db);
    try {
      await client.connect();
      const { rows } = await client.query("SELECT to_regclass('public.users') AS t");
      if (!rows[0].t) throw new Error('таблиця users ще не створена');
      // ті самі параметри, що й у src/common/security/argon2.options.ts (argon2id, 19 МіБ, 2 проходи, 1 потік)
      const hash = await argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
      const res = await client.query(
        'INSERT INTO users (username, password_hash) VALUES ($1, $2) ON CONFLICT (username) DO NOTHING',
        [username, hash],
      );
      console.log(res.rowCount ? `Користувача "${username}" створено` : `Користувач "${username}" вже існує`);
      return;
    } catch (e) {
      console.log(`Очікування (${attempt}/60): ${e.message}`);
      await sleep(2000);
    } finally {
      await client.end().catch(() => {});
    }
  }
  throw new Error('Не вдалося створити користувача');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
