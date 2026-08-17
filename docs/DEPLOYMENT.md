# Deployment

## Status

- Local Docker Compose — **Status: implemented**.
- Railway-ready container/configuration — **Status: partial**.
- Фактический Railway deployment и production smoke — **Status: not verified**.

## Local Docker

```bash
docker compose up --build
```

### Services

| Service | Image/build | Network exposure | Healthcheck |
| --- | --- | --- | --- |
| `bot` | repository Dockerfile, target `runtime` | `${PORT:-3000}:3000` | `GET /ready` через Node `fetch` |
| `postgres` | `postgres:16-alpine` | только Compose network | `pg_isready` |
| `redis` | `redis:7-alpine` | только Compose network | `redis-cli ping` |

`bot` зависит от healthy PostgreSQL и Redis. Все services используют `restart: unless-stopped`. Bot имеет `init: true`, `stop_grace_period: 20s` и `/tmp` tmpfs на 128 MiB.

### Volumes

- `postgres_data` → `/var/lib/postgresql/data`;
- `redis_data` → `/data`.

Redis запущен с AOF. `docker compose down` сохраняет volumes; `docker compose down --volumes` удаляет данные.

## Docker image

Multi-stage Dockerfile содержит stages:

1. `dependencies` — `npm ci`;
2. `build` — Prisma generate и TypeScript build;
3. `production-dependencies` — production-only install и Prisma Client;
4. `runtime` — compiled `dist`, production dependencies, Prisma schema/migrations и entrypoint.

Runtime работает как non-root user `musicbot`, exposes port 3000 и не содержит `.env` files.

## Production migrations

`docker-entrypoint.sh` выполняет:

```text
npx prisma migrate deploy
exec node dist/app/bootstrap.js
```

Таким образом migrations применяются автоматически при каждом container start, включая Railway, если используется repository Dockerfile. Failure migration не допускает запуск application process.

Автоматического rollback migrations нет. Для rollback приложения используйте предыдущий image; database rollback требует отдельной forward migration или проверенной manual procedure.

## Health endpoints

| Endpoint | Purpose | Dependencies |
| --- | --- | --- |
| `GET /health` | process liveness | не проверяет external services |
| `GET /ready` | traffic readiness | `SELECT 1` в PostgreSQL и Redis `PING` |
| `GET /metrics` | Prometheus-compatible in-memory metrics | не проверяет dependencies |

Unsupported method возвращает 405; неизвестный path — 404. `/metrics` не имеет application-level authentication.

## Graceful shutdown

На `SIGTERM` и `SIGINT` process:

1. останавливает Telegram polling, если он стартовал;
2. закрывает HTTP server;
3. закрывает BullMQ worker/queue и их Redis connections;
4. закрывает основной Redis client;
5. disconnect-ит Prisma.

Это соответствует Railway redeploy lifecycle.

## Railway Production

```mermaid
flowchart TD
    GH[GitHub repository] --> APP[Railway bot service]
    APP --> IMAGE[Dockerfile build]
    APP --> PG[(Railway PostgreSQL)]
    APP --> REDIS[(Railway Redis)]
    APP --> TG[Telegram Bot API<br/>long polling]
```

### Setup

1. Создайте Railway project.
2. Добавьте PostgreSQL service.
3. Добавьте Redis service.
4. Создайте application service из GitHub repository.
5. Выберите repository Dockerfile.
6. Настройте Railway reference variables для PostgreSQL и Redis.
7. Добавьте application/provider variables.
8. Настройте healthcheck path `/ready`.
9. Deploy и проверьте migration/startup logs.

### Required variables

```text
NODE_ENV=production
TELEGRAM_BOT_TOKEN
DATABASE_URL
REDIS_URL
PORT
LOG_LEVEL
```

Для Spotify URL/text search также нужны:

```text
SPOTIFY_CLIENT_ID
SPOTIFY_CLIENT_SECRET
```

`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` нужны локальному Compose database service, но обычно не нужны Railway application service, если `DATABASE_URL` предоставляется plugin/service reference.

Полный список: [Configuration](./CONFIGURATION.md).

## Production verification checklist

После deploy:

```text
prisma migrate deploy succeeded
postgres_connected
redis_connected
queue_worker_started
health_server_started
telegram_bot_started
GET /health = 200
GET /ready = 200
```

Railway deployment в рамках текущего repository состояния не выполнялся, поэтому эти пункты нельзя считать подтверждёнными production evidence.

Подробнее: [Troubleshooting](./TROUBLESHOOTING.md), [Security](./SECURITY.md).
