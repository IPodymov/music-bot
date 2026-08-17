# Troubleshooting

## Bot does not start

**Possible causes:** invalid/missing environment, failed migration, PostgreSQL/Redis unavailable, invalid Telegram token.

**Diagnose:**

```bash
docker compose ps --all
docker compose logs --tail=200 bot
```

Проверьте наличие `postgres_connected`, `redis_connected`, `health_server_started`. Config failure содержит `Invalid environment configuration. Check: ...` без secret values.

**Fix:** исправьте variables по [Configuration](./CONFIGURATION.md), затем:

```bash
docker compose up --build
```

## Infrastructure starts, but bot ignores messages

**Possible cause:** `TELEGRAM_BOT_TOKEN=PUT_REAL_TOKEN_HERE`; application запускает health server, но пропускает polling.

**Diagnose:**

```bash
docker compose logs bot | grep telegram
```

Ищите `telegram_polling_skipped` или отсутствие `telegram_bot_started`.

**Fix:** установите настоящий token и пересоздайте bot container:

```bash
docker compose up --detach --force-recreate bot
```

Убедитесь, что сообщение отправляется боту, которому принадлежит указанный token.

## Cannot connect to PostgreSQL

**Diagnose:**

```bash
docker compose ps postgres
docker compose logs --tail=100 postgres
docker compose exec postgres sh -lc 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

**Possible causes:** неправильный `DATABASE_URL`, несовпадение database/user/password, повреждённый volume, использование hostname `postgres` вне Compose.

**Fix:** внутри Compose используйте service hostname `postgres`. Для host Node process задайте URL базы, доступной с host. Не удаляйте volume без backup.

## Cannot connect to Redis

**Diagnose:**

```bash
docker compose ps redis
docker compose logs --tail=100 redis
docker compose exec redis redis-cli ping
```

Ожидается `PONG`. В Compose `REDIS_URL` должен использовать hostname `redis`; Redis port на host не опубликован.

## Spotify provider is not configured

**Symptom:** `Поддержка этого музыкального сервиса пока не настроена.`

**Check:** `SPOTIFY_CLIENT_ID` и `SPOTIFY_CLIENT_SECRET` должны быть непустыми и принадлежать одному Spotify Developer app. Callback URL для текущего Client Credentials flow не нужен.

После изменения `.env`:

```bash
docker compose up --detach --force-recreate bot
```

## Spotify API returns 401

**Possible causes:** invalid Client ID/secret, credentials от разных apps, отозванный secret или stale cached token.

**Diagnose:** ищите `ProviderError` с code `PROVIDER_HTTP_401` в bot logs. Не выводите token или Authorization header.

После проверки credentials можно удалить только cached application token:

```bash
docker compose exec redis redis-cli DEL provider:spotify:access-token
docker compose restart bot
```

Не используйте `FLUSHALL`: Redis также хранит BullMQ, limits и idempotency.

## Spotify API returns 403

**Possible causes:** ограничения Spotify Development Mode, отсутствие требуемого Premium/status у owner account, quota/application access restrictions.

**Fix:** проверьте app owner и status в Spotify Developer Dashboard и актуальные [Spotify quota requirements](https://developer.spotify.com/documentation/web-api/concepts/quota-modes). Это нельзя исправить callback URL или обходом API policy.

## Bot returns “Музыкальный сервис временно недоступен”

Это safe mapping `ProviderError`. Проверьте structured fields `provider`, `status`, `code`/HTTP status в logs. Для 401/403 используйте разделы выше; для 429/5xx adapter выполняет максимум два bounded attempts.

## Apple Music, Deezer, Tidal, YouTube Music или SoundCloud link fails

**Cause:** adapters существуют только как typed stubs.

**Expected response:** `Поддержка этого музыкального сервиса пока не настроена.`

Это не credential issue: production metadata integration ещё не реализована. См. [Providers](./PROVIDERS.md).

## Spotify short link is rejected

`spotify.link` и `spoti.fi` классифицируются, но текущий adapter не следует redirects. Отправьте canonical URL вида:

```text
https://open.spotify.com/track/{track-id}
```

## Audio is unavailable

**Expected current behavior:** production `AuthorizedAudioProviderRegistry` пуст. Metadata может быть найдено, но файл не отправляется.

Повторная отправка возможна только для существующего `AudioSource` с `distributionAllowed=true` и известным Telegram `file_id`. Не устанавливайте permission без подтверждённых прав. См. [Audio delivery](./AUDIO_DELIVERY.md).

## Duplicate update is ignored

Redis хранит `telegram:update:{update_id}` до `IDEMPOTENCY_TTL_SECONDS`. Если processing завершился ошибкой после claim, повтор того же update ID также игнорируется до TTL. Новый Telegram message получает новый update ID.

## Rate limit response

Default — 10 updates за 30 секунд на Telegram user, включая commands. Измените `RATE_LIMIT_MAX_REQUESTS`/`RATE_LIMIT_WINDOW_SECONDS` и пересоздайте bot container.

## Prisma errors

```bash
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:deploy
```

В Docker просмотрите начало bot logs: entrypoint применяет migrations до запуска Node process. Не редактируйте уже применённую migration.

## `/ready` returns 503

`/health` проверяет только process, а `/ready` выполняет PostgreSQL `SELECT 1` и Redis `PING`.

```bash
curl -i http://localhost:3000/health
curl -i http://localhost:3000/ready
docker compose logs --tail=100 bot postgres redis
```

## Port 3000 is already in use

```bash
PORT=3300 docker compose up --build
curl http://localhost:3300/ready
```

Shell `PORT` меняет Compose host mapping. Штатный container server остаётся на port из `.env`, обычно 3000.

## Docker rebuild problems

```bash
docker compose down
docker compose build --no-cache
docker compose up
```

Если проблема относится к dependency download, проверьте network/Docker registry. Не удаляйте volumes без необходимости.

## Graceful shutdown takes too long

```bash
docker compose stop --timeout 20 bot
docker compose logs --tail=100 bot
```

Ожидаемые events: `shutdown_started`, затем `shutdown_completed`. Worker закрывает активные resources до завершения process.

## Railway deployment

Проверьте Railway variables, `/ready`, migration logs и наличие `telegram_bot_started`. Production deployment не подтверждён текущими automated tests; подробности в [Deployment](./DEPLOYMENT.md).
