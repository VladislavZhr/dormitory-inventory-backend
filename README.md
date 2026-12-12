# Dormitory Inventory – серверна частина

REST API вебзастосунку для обліку інвентарю та студентів у гуртожитку: облік мешканців, видача та повернення інвентарю, складські залишки, інвентаризація та звітність у форматі XLSX.

## Можливості

- автентифікація за іменем користувача та паролем, токен JWT, обмеження кількості спроб входу;
- зберігання паролів у вигляді хеш-значень Argon2id;
- облік студентів: додавання, редагування, виселення, пошук, імпорт із файлу XLSX (до 4 МіБ і 2000 записів);
- видача й повернення інвентарю з перевіркою залишку на складі в транзакціях;
- склад: додавання, коригування та видалення видів інвентарю;
- інвентаризація з фіксацією залишків на обрану дату;
- експорт загального звіту про закріплений інвентар у файл XLSX;
- журнал операцій з персональними даними студентів з автоматичним видаленням записів після строку зберігання;
- документація REST API у Swagger.

## Технології

Node.js 22, NestJS, TypeORM, PostgreSQL, Passport (JWT), Argon2, ExcelJS, Swagger (OpenAPI).

## Структура

```
src/
  auth/        автентифікація, стратегії Passport, обмеження спроб входу
  users/       облікові записи користувачів і зміна пароля
  students/    облік та імпорт студентів
  inventory/   склад, видача й повернення інвентарю, звіт XLSX
  audit/       інвентаризація
  pd-log/      журнал операцій з персональними даними
  common/      обробка помилок, параметри безпеки
  db/          підключення до бази даних
scripts/seed-admin.js   створення першого користувача
```

## Змінні середовища

| Змінна | Призначення |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS` | підключення до PostgreSQL |
| `JWT_SECRET` | ключ підпису токенів (обов’язковий) |
| `JWT_EXPIRES` | строк дії токена, наприклад `8h` |
| `PORT` | порт сервера (типово 3000) |
| `NODE_ENV` | `development` – без SSL до локальної бази даних |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | перший користувач для `scripts/seed-admin.js` |

## Запуск

```bash
npm install
docker compose up -d          # PostgreSQL для розробки (пароль – змінна DB_PASS)
npm run start:dev             # http://localhost:3000/api
node scripts/seed-admin.js    # перший користувач
```

Документація REST API: `http://localhost:3000/api/docs`.

Повний стенд разом із клієнтською частиною описано в репозиторії [dormitory-inventory-tests](https://github.com/VladislavZhr/dormitory-inventory-tests).

## Пов’язані репозиторії

- [dormitory-inventory-frontend](https://github.com/VladislavZhr/dormitory-inventory-frontend) – клієнтська частина
- [dormitory-inventory-tests](https://github.com/VladislavZhr/dormitory-inventory-tests) – тестовий стенд та автоматизовані тести
