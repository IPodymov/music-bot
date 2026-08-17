# Telegram Music Resolver

MVP Telegram-бота, который принимает ссылку на трек или запрос `исполнитель — трек`, получает официальные metadata, сопоставляет запись с внутренним `CanonicalTrack`, сохраняет историю и пытается повторно отправить только разрешённое аудио через Telegram `file_id`.

Проект не загружает аудио из Spotify, Apple Music, Deezer, Tidal, YouTube Music или SoundCloud и не реализует DRM bypass, stream ripping или обход подписок. Эти сервисы используются как источники metadata.

## Архитектура

Проект — модульный монолит с одним runtime-процессом:

- `src/bot` — grammY transport, middleware, команды и пользовательские сообщения;
- `src/modules/*/domain` — `CanonicalTrack`, классификация и matching без инфраструктурных типов;
- `src/modules/*/application` — resolution, history, analytics и audio delivery use cases;
- `src/modules/*/infrastructure` — Prisma repository adapters;
- `src/providers` — изолированные metadata adapters;
- `src/infrastructure` — PostgreSQL, Redis, BullMQ, Pino и HTTP health server;
- `src/app/bootstrap.ts` — явная сборка зависимостей и graceful shutdown.

Telegram handlers не обращаются напрямую к SQL или provider API. Spotify payloads валидируются Zod и преобразуются в `ProviderTrackMetadata` внутри adapter.

## Требования

- Docker и Docker Compose — рекомендуемый способ запуска;
- либо Node.js 22+, npm, PostgreSQL 16+ и Redis 7+ для запуска без Docker;
- Telegram bot token от BotFather;
- Spotify Client ID/Secret для Spotify URLs и текстового поиска.

## Первый запуск

```bash
git clone <repository-url>
cd music-resolver
# укажите TELEGRAM_BOT_TOKEN, SPOTIFY_CLIENT_ID и SPOTIFY_CLIENT_SECRET в .env
docker compose up --build
```

Compose дождётся healthy PostgreSQL и Redis, применит Prisma migrations и запустит приложение. Бот работает через long polling.

Если в `.env` оставлен `TELEGRAM_BOT_TOKEN=PUT_REAL_TOKEN_HERE`, приложение поднимет PostgreSQL, Redis, BullMQ и health endpoints, но намеренно не начнёт Telegram polling. Это позволяет проверить локальную инфраструктуру без фиктивного Telegram API.

Проверка:

```bash
curl http://localhost:3000/health
curl http://localhost:3000/ready
curl http://localhost:3000/metrics
```

`/metrics` возвращает Prometheus-совместимые метрики Telegram updates, resolution, providers, matching, audio delivery и BullMQ.

Ожидаемые ответы: `{"status":"ok"}` и `{"status":"ready"}`.

## Environment variables

Локальные значения находятся в `.env`; production-заготовка без секретов — в `.env.production`. Оба файла исключены из Git. Файлы `.env.example`, `.env.sample` и `.env.template` не используются.

Обязательные application variables:

| Variable | Назначение |
| --- | --- |
| `NODE_ENV` | `development`, `test` или `production` |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token |
| `DATABASE_URL` | PostgreSQL connection URL |
| `REDIS_URL` | Redis connection URL |
| `PORT` | HTTP health port, по умолчанию `3000` |

Provider и operational variables:

| Variable | Назначение |
| --- | --- |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Spotify Client Credentials |
| `LOG_LEVEL` | Pino log level |
| `INPUT_MAX_LENGTH` | Максимальная длина сообщения |
| `RATE_LIMIT_MAX_REQUESTS` | Запросов пользователя за окно |
| `RATE_LIMIT_WINDOW_SECONDS` | Размер rate-limit окна |
| `IDEMPOTENCY_TTL_SECONDS` | TTL обработанных Telegram update IDs |
| `PROVIDER_CACHE_TTL_SECONDS` | TTL provider metadata cache |
| `PROVIDER_REQUEST_TIMEOUT_MS` | Timeout официального provider API |
| `AUDIO_MAX_BYTES` | Максимальный размер временного разрешённого файла |
| `TEMP_AUDIO_DIR` | Временный каталог audio delivery |

Все application variables читаются и валидируются только в `src/app/config.ts`. Production deployment должен передавать их через environment, без `localhost` и без файлов с секретами в image.

## Prisma migrations

Контейнер выполняет `prisma migrate deploy` перед каждым запуском приложения.

Для изменения schema локально:

```bash
npm run prisma:migrate
npm run prisma:generate
npm run prisma:validate
```

Не изменяйте уже выпущенные migration files; создавайте новую migration.

## Команды разработки

```bash
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm run check
```

`npm run check` последовательно запускает typecheck, lint и tests.

## Поддерживаемый MVP

- `/start`, `/help`, `/history`;
- commandless URL/text flow;
- Spotify track metadata и текстовый search через официальный Web API;
- provider-neutral adapters для Apple Music, Deezer, Tidal, YouTube Music и SoundCloud, которые сейчас возвращают typed `ProviderNotConfiguredError`;
- conservative matching по ISRC, provider ID, title/artist/duration и fuzzy fallback;
- PostgreSQL users, tracks, sources, history, raw search events, audio sources и track aggregates;
- Redis metadata cache, fixed-window rate limit и Telegram update idempotency;
- BullMQ refresh jobs для `TrackStats`;
- повторная отправка разрешённого Telegram `file_id`;
- `/health`, `/ready` и graceful `SIGTERM`/`SIGINT` shutdown.

Ни один downloadable audio provider в MVP не включён: для него необходимо отдельно подтвердить права, реализовать allowlisted adapter и пройти security/compliance review. Поэтому обычный metadata result завершится сообщением «Аудиофайл для этого трека сейчас недоступен».

## Production build

```bash
docker build -t telegram-music-resolver .
```

Multi-stage image устанавливает зависимости, генерирует Prisma Client, компилирует TypeScript и запускает runtime не от root. В image не копируются `.env` files. Временные файлы находятся под `/tmp` и удаляются после отправки.

## Railway deployment

1. Создайте Railway project.
2. Добавьте Railway PostgreSQL.
3. Добавьте Railway Redis.
4. Создайте bot service из GitHub repository.
5. Выберите repository `Dockerfile` как build/deploy source.
6. Настройте environment variables.
7. Deploy service и проверьте `/ready` и логи `telegram_bot_started`.

Минимальные Railway variables:

```text
NODE_ENV=production
TELEGRAM_BOT_TOKEN
DATABASE_URL
REDIS_URL
SPOTIFY_CLIENT_ID
SPOTIFY_CLIENT_SECRET
PORT=3000
LOG_LEVEL=info
```

Railway может автоматически предоставить `DATABASE_URL` и Redis credentials через reference variables. Один и тот же Dockerfile применяет migrations, запускает long polling и корректно обрабатывает `SIGTERM` при redeploy. Для healthcheck используйте `/ready`; `/health` проверяет только жизнеспособность процесса.
