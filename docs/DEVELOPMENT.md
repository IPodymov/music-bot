# Разработка

## Prerequisites

Рекомендуемый путь:

- Docker с Compose v2;
- свободный host port `3000` или переопределение `PORT` для Compose mapping;
- Telegram bot token;
- Spotify credentials для Spotify metadata и текстового поиска.

Для запуска без Docker дополнительно нужны Node.js 22+, npm, PostgreSQL и Redis, доступные с host machine.

## Installation

```bash
git clone https://github.com/IPodymov/music-bot.git
cd music-bot
npm install
touch .env
```

Заполните `.env` по [Configuration](./CONFIGURATION.md). Файл не коммитится.

## Docker development

```bash
docker compose up --build
```

Compose:

1. запускает PostgreSQL и Redis;
2. ждёт их healthchecks;
3. собирает runtime image;
4. выполняет `prisma migrate deploy` через `docker-entrypoint.sh`;
5. запускает compiled application.

Фоновый режим:

```bash
docker compose up --build --detach
docker compose ps
```

Если host port 3000 занят:

```bash
PORT=3300 docker compose up --build
curl http://localhost:3300/ready
```

Внутри container HTTP server по-прежнему слушает значение `PORT` из `.env`; штатная локальная конфигурация использует `3000`.

## Logs

```bash
docker compose logs --follow bot
docker compose logs --follow postgres
docker compose logs --follow redis
```

Логи приложения пишет Pino в JSON. Полезные startup events: `postgres_connected`, `redis_connected`, `queue_worker_started`, `health_server_started`, `telegram_bot_started`.

## Stopping environment

```bash
docker compose down
```

Именованные volumes сохраняются. Команда ниже удаляет локальные PostgreSQL и Redis data и является destructive:

```bash
docker compose down --volumes
```

## Rebuilding

Обычная пересборка:

```bash
docker compose up --build
```

Полная пересборка без Docker layer cache:

```bash
docker compose down
docker compose build --no-cache
docker compose up
```

## Local Node.js workflow

```bash
npm run dev
```

`dev` запускает `tsx watch src/app/bootstrap.ts`. `dotenv` читает `.env`. Значения `postgres` и `redis` из Docker-конфигурации разрешаются только в Compose network, поэтому для host запуска укажите URL реально доступных с host PostgreSQL и Redis.

Compiled запуск:

```bash
npm run build
npm run prisma:migrate:deploy
npm start
```

Вне Docker migrations автоматически не применяются командой `npm start`.

## Package scripts

| Command | Реальное действие |
| --- | --- |
| `npm run dev` | `tsx watch src/app/bootstrap.ts` |
| `npm run build` | TypeScript build в `dist/` |
| `npm start` | запуск `dist/app/bootstrap.js` |
| `npm test` | однократный Vitest run |
| `npm run test:watch` | Vitest watch mode |
| `npm run lint` | ESLint всего проекта |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run check` | typecheck, lint и tests |
| `npm run prisma:generate` | генерация Prisma Client |
| `npm run prisma:migrate` | `prisma migrate dev` |
| `npm run prisma:migrate:deploy` | применение готовых migrations |
| `npm run prisma:validate` | validation Prisma schema |
| `npm run prisma:studio` | Prisma Studio |

Отдельного formatter script нет. `npm run check` не включает production build.

## Database migrations

После изменения `prisma/schema.prisma`:

```bash
npm run prisma:migrate
npm run prisma:generate
npm run prisma:validate
```

Не изменяйте применённые migration files. Создавайте новую forward migration. Подробнее: [Database](./DATABASE.md).

## Redis

Redis container не публикует port на host. В Compose к нему обращаются по `redis://redis:6379`. Данные сохраняются в `redis_data`, server запущен с AOF (`--appendonly yes`).

## Health и diagnostics

```bash
curl http://localhost:3000/health
curl http://localhost:3000/ready
curl http://localhost:3000/metrics
```

Если запуск не удался, используйте [Troubleshooting](./TROUBLESHOOTING.md).
