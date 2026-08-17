# Конфигурация

## Source of truth

Application variables валидируются Zod schema в `src/app/config.ts`. `POSTGRES_*` не входят в `AppConfig`: они используются только `docker-compose.yml` для создания локальной PostgreSQL database.

В текущем workspace существуют `.env` и `.env.production`. Оба исключены из Git и Docker build context. `.env.development` отсутствует, хотя также указан в `.gitignore`.

## Application

| Variable | Required | Default | Description |
| --- | ---: | --- | --- |
| `NODE_ENV` | yes | — | Одно из `development`, `test`, `production` |
| `PORT` | no | `3000` | HTTP port для `/health`, `/ready`, `/metrics`; в текущем Compose container port и healthcheck зафиксированы на 3000 |
| `LOG_LEVEL` | no | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace` или `silent` |

## Telegram

| Variable | Required | Default | Description |
| --- | ---: | --- | --- |
| `TELEGRAM_BOT_TOKEN` | yes | — | Bot API token. Значение `PUT_REAL_TOKEN_HERE` валидно для infrastructure smoke, но отключает long polling |

## PostgreSQL

| Variable | Required | Default | Description |
| --- | ---: | --- | --- |
| `DATABASE_URL` | yes | — | Prisma PostgreSQL connection URL |
| `POSTGRES_USER` | Docker only | — | Local Compose database user |
| `POSTGRES_PASSWORD` | Docker only | — | Local Compose database password |
| `POSTGRES_DB` | Docker only | — | Local Compose database name |

`DATABASE_URL` внутри Compose должен использовать hostname `postgres`. Railway предоставляет отдельный connection URL и не использует локальные `POSTGRES_*` для application service.

## Redis

| Variable | Required | Default | Description |
| --- | ---: | --- | --- |
| `REDIS_URL` | yes | — | Redis connection URL для cache, limits, idempotency и BullMQ |

В Compose hostname равен `redis`.

Для штатного Compose запуска оставляйте `PORT=3000` внутри `.env`. Другой host port задавайте как shell override, например `PORT=3300 docker compose up`, — это изменит левую сторону port mapping, но не container port.

## Limits

| Variable | Required | Default | Description |
| --- | ---: | --- | --- |
| `INPUT_MAX_LENGTH` | no | `2048` | Максимум символов входного сообщения; допустимый config range — 1–4096 |
| `RATE_LIMIT_MAX_REQUESTS` | no | `10` | Максимум Telegram updates пользователя в одном fixed window |
| `RATE_LIMIT_WINDOW_SECONDS` | no | `30` | Длительность rate-limit window |
| `IDEMPOTENCY_TTL_SECONDS` | no | `86400` | TTL ключа обработанного Telegram `update_id` |
| `PROVIDER_CACHE_TTL_SECONDS` | no | `3600` | TTL успешной Spotify metadata cache |
| `PROVIDER_REQUEST_TIMEOUT_MS` | no | `5000` | Timeout каждого Spotify HTTP attempt; минимум 100 ms |

## Providers

| Variable | Required | Default | Description |
| --- | ---: | --- | --- |
| `SPOTIFY_CLIENT_ID` | Spotify only | unset | Spotify Web API application ID |
| `SPOTIFY_CLIENT_SECRET` | Spotify only | unset | Spotify Web API application secret |
| `APPLE_MUSIC_TEAM_ID` | no | unset | Parsed, но текущий Apple Music stub не использует значение |
| `APPLE_MUSIC_KEY_ID` | no | unset | Parsed, но не используется |
| `APPLE_MUSIC_PRIVATE_KEY` | no | unset | Parsed, но не используется |
| `DEEZER_APP_ID` | no | unset | Parsed, но текущий Deezer stub не использует значение |
| `DEEZER_APP_SECRET` | no | unset | Parsed, но не используется |
| `SOUNDCLOUD_CLIENT_ID` | no | unset | Parsed, но текущий SoundCloud stub не использует значение |

Пустые optional credentials преобразуются в `undefined`. Tidal и YouTube Music credentials в config schema отсутствуют.

## Audio

| Variable | Required | Default | Description |
| --- | ---: | --- | --- |
| `AUDIO_MAX_BYTES` | no | `50000000` | Проверяемый максимальный размер временного файла после download |
| `TEMP_AUDIO_DIR` | no | `/tmp/musicbot` | Каталог временных файлов audio delivery |

Текущий production registry не содержит ни одного `AuthorizedAudioProvider`, поэтому download path фактически не активирован.

## Spotify

`SPOTIFY_CLIENT_ID` и `SPOTIFY_CLIENT_SECRET` создаются в [Spotify Developer Dashboard](https://developer.spotify.com/dashboard). Adapter использует server-to-server **Client Credentials Flow**:

1. получает application access token через `accounts.spotify.com/api/token`;
2. кеширует token в Redis до `expires_in - 60` секунд, минимум на 60 секунд;
3. вызывает официальный Web API для track metadata или search.

Callback URL и user OAuth не участвуют в текущем metadata flow. Spotify Development Mode требует действующего Web API access; актуальные account/quota требования проверяйте в [официальной документации Spotify](https://developer.spotify.com/documentation/web-api/concepts/quota-modes).

## Безопасный локальный шаблон

Создайте `.env` вручную; не добавляйте этот файл в Git:

```dotenv
NODE_ENV=development
TELEGRAM_BOT_TOKEN=PUT_REAL_TOKEN_HERE

DATABASE_URL=postgresql://musicbot:change-me@postgres:5432/musicbot
POSTGRES_USER=musicbot
POSTGRES_PASSWORD=change-me
POSTGRES_DB=musicbot

REDIS_URL=redis://redis:6379
PORT=3000
LOG_LEVEL=debug

SPOTIFY_CLIENT_ID=
SPOTIFY_CLIENT_SECRET=

INPUT_MAX_LENGTH=2048
RATE_LIMIT_MAX_REQUESTS=10
RATE_LIMIT_WINDOW_SECONDS=30
IDEMPOTENCY_TTL_SECONDS=86400
PROVIDER_CACHE_TTL_SECONDS=3600
PROVIDER_REQUEST_TIMEOUT_MS=5000
AUDIO_MAX_BYTES=50000000
TEMP_AUDIO_DIR=/tmp/musicbot
```

Для production передавайте значения через Railway variables или другой secret manager. `.env.production` в repository image не копируется.

## Security notice

**Never commit `.env` files or production secrets.** Не логируйте Telegram token, provider secrets, OAuth/access tokens, private keys и connection URLs с credentials.

Подробнее: [Security](./SECURITY.md) и [Deployment](./DEPLOYMENT.md).
