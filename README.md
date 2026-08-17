# Telegram Music Resolver

Telegram-бот на TypeScript, который принимает ссылку на трек или запрос `artist - track`, получает metadata, сопоставляет результат с внутренним `CanonicalTrack`, сохраняет историю и пытается отправить только разрешённое к распространению аудио.

## Features

- команды `/start`, `/help`, `/history` и основной сценарий без команд;
- классификация ссылок Spotify, Apple Music, Deezer, Tidal, YouTube Music и SoundCloud;
- официальный Spotify Web API adapter для track URL и текстового поиска;
- консервативное сопоставление треков по ISRC, source ID, названию, артисту, длительности и версии;
- PostgreSQL persistence для пользователей, треков, истории, analytics и audio sources;
- Redis для cache, rate limiting, Telegram update idempotency и BullMQ;
- повторная отправка разрешённого аудио по Telegram `file_id`;
- structured logging, `/health`, `/ready` и `/metrics`.

Apple Music, Deezer, Tidal, YouTube Music и SoundCloud пока имеют только URL classification и typed stub adapters. Production audio provider не подключён.

## Architecture

Проект реализован как modular monolith. Telegram transport находится в `src/bot`, orchestration — в `src/app`, domain/application code — в `src/modules`, внешние metadata adapters — в `src/providers`, технические adapters — в `src/infrastructure`.

Подробнее: [Architecture](./docs/ARCHITECTURE.md).

## Tech Stack

Node.js 22+, TypeScript, grammY, PostgreSQL, Prisma, Redis, BullMQ, Zod, Pino, Vitest, Docker и Docker Compose. Railway является целевой production-платформой, но deployment из этого репозитория пока не подтверждён.

## Quick Start

```bash
git clone https://github.com/IPodymov/music-bot.git
cd music-bot
touch .env
# заполните .env по docs/CONFIGURATION.md
docker compose up --build
```

Compose запускает `bot`, `postgres` и `redis`, ждёт healthy dependencies и применяет Prisma migrations через container entrypoint. Бот использует long polling.

Проверка процесса:

```bash
curl http://localhost:3000/health
curl http://localhost:3000/ready
curl http://localhost:3000/metrics
```

## Environment

Основные переменные:

- `TELEGRAM_BOT_TOKEN`;
- `DATABASE_URL`;
- `REDIS_URL`;
- `SPOTIFY_CLIENT_ID` и `SPOTIFY_CLIENT_SECRET`;
- `PORT`, `NODE_ENV`, `LOG_LEVEL`.

В рабочем каталоге используются локальные `.env` и `.env.production`; оба файла исключены из Git. `.env.development` сейчас отсутствует. `.env.example` намеренно не используется.

Полный список и безопасный шаблон: [Configuration](./docs/CONFIGURATION.md).

## Development

```bash
npm install
npm run dev
npm run check
npm run build
```

Для обычной разработки рекомендуется Docker. Запуск Node.js на host требует отдельно доступных PostgreSQL и Redis; Docker hostnames `postgres` и `redis` вне Compose network не разрешаются.

Подробнее: [Development](./docs/DEVELOPMENT.md).

## Tests

```bash
npm test
npm run test:watch
npm run check
```

Текущий suite покрывает domain/application и adapter boundaries с mocks/fakes. Настоящих Postgres, Redis и Telegram integration/E2E tests пока нет.

Подробнее: [Testing](./docs/TESTING.md).

## Documentation

- [Architecture](./docs/ARCHITECTURE.md)
- [Development](./docs/DEVELOPMENT.md)
- [Configuration](./docs/CONFIGURATION.md)
- [Database](./docs/DATABASE.md)
- [Telegram](./docs/TELEGRAM.md)
- [Track resolution](./docs/TRACK_RESOLUTION.md)
- [Providers](./docs/PROVIDERS.md)
- [Analytics](./docs/ANALYTICS.md)
- [Audio delivery](./docs/AUDIO_DELIVERY.md)
- [Security](./docs/SECURITY.md)
- [Testing](./docs/TESTING.md)
- [Deployment](./docs/DEPLOYMENT.md)
- [Troubleshooting](./docs/TROUBLESHOOTING.md)

## Deployment

Production image собирается multi-stage [Dockerfile](./Dockerfile), запускается не от root, применяет `prisma migrate deploy` и корректно обрабатывает `SIGTERM`/`SIGINT`. Для Railway нужны отдельные PostgreSQL и Redis services и environment variables.

Подробнее: [Deployment](./docs/DEPLOYMENT.md).

## Project Status

| Component | Status | Notes |
| --- | --- | --- |
| Telegram long polling и команды | implemented | Webhook отсутствует |
| Spotify metadata и text search | implemented | Требует действующего Spotify Web API access |
| Apple Music, Deezer, Tidal, YouTube Music, SoundCloud | partial | URL распознаётся, metadata adapter возвращает `ProviderNotConfiguredError` |
| Canonical matching | implemented | Rules-based, без ML |
| History и raw analytics | implemented | Агрегация `TrackStats` выполняется BullMQ worker |
| Audio delivery core | partial | `file_id` и временный файл поддержаны, production audio provider не зарегистрирован |
| Docker development | implemented | `bot`, PostgreSQL и Redis |
| Railway deployment | planned | Конфигурация подготовлена, deployment не проверен |

Проект не предназначен для DRM bypass, stream ripping, обхода подписок или неразрешённого распространения музыки.
