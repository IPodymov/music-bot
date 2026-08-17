# Архитектура

## Общая модель

**Status: implemented.** Проект — modular monolith: один Node.js process содержит grammY bot, application services, BullMQ queue/worker и HTTP health server. PostgreSQL и Redis остаются внешними инфраструктурными services.

```mermaid
flowchart TD
    USER[Telegram user] --> TG[Telegram Bot API]
    TG --> BOT[grammY transport<br/>src/bot]
    BOT --> APP[TrackRequestService<br/>src/app]
    APP --> USERS[Users module]
    APP --> RESOLVER[TrackResolver<br/>Tracks application]
    RESOLVER --> REGISTRY[ProviderRegistry]
    REGISTRY --> SPOTIFY[Spotify adapter]
    REGISTRY --> STUBS[Other provider stubs]
    RESOLVER --> MATCHER[CanonicalMatcher<br/>Tracks domain]
    RESOLVER --> TRACK_REPO[PrismaTrackRepository]
    APP --> HISTORY[History module]
    APP --> ANALYTICS[Analytics module]
    APP --> AUDIO[AudioDeliveryService]
    TRACK_REPO --> PG[(PostgreSQL)]
    USERS --> PG
    HISTORY --> PG
    ANALYTICS --> PG
    AUDIO --> PG
    SPOTIFY --> REDIS[(Redis)]
    BOT --> REDIS
    ANALYTICS --> QUEUE[BullMQ queue + worker]
    QUEUE --> REDIS
    QUEUE --> PG
    AUDIO --> TELEGRAM_AUDIO[Telegram sendAudio]
```

## Слои

### Telegram transport

`src/bot` принимает grammY `Context`, создаёт request context, применяет idempotency и rate limiting, преобразует update в application input и форматирует ответ. Transport не вызывает Prisma, Redis или provider API напрямую.

### Application layer

- `TrackRequestService` координирует user upsert, classification, resolution, history, audio delivery и analytics.
- `TrackResolver` выбирает provider, получает `ProviderTrackMetadata`, создаёт или находит `CanonicalTrack` и проверяет наличие audio source.
- `HistoryService`, `GetHistoryService`, `AnalyticsService` и `AudioDeliveryService` реализуют отдельные use cases.

Application layer зависит от явных ports/repositories, а concrete dependencies собираются в `src/app/bootstrap.ts`. DI container не используется.

### Domain layer

`src/modules/tracks/domain` содержит `CanonicalTrack`, normalization, version detection, `InputClassifier` и `CanonicalMatcher`. Эти типы не зависят от grammY, Prisma, Redis или provider response DTO.

### Infrastructure layer

`src/infrastructure` содержит Prisma client factory, Redis connection/cache/rate-limit/idempotency adapters, BullMQ и HTTP health/metrics server. ORM records преобразуются в application/domain types внутри repository adapters.

### Providers

`src/providers` изолирует особенности внешних каталогов. Только `SpotifyProvider` вызывает внешний API; остальные adapters наследуют `NotConfiguredProvider` и завершаются typed error.

### Database

PostgreSQL хранит internal users, canonical tracks, provider source identities, history, raw search events, aggregates и audio source permissions. Подробности: [Database](./DATABASE.md).

### Redis

Redis используется через специализированные adapters:

- Spotify access-token и metadata cache;
- fixed-window rate limiting;
- Telegram `update_id` idempotency;
- BullMQ queue state.

### Queues

Queue `analytics-aggregation` и worker создаются в том же process. Worker пересчитывает `TrackStats`; это не отдельный microservice. Job payload валидируется Zod и содержит только UUID `trackId`.

## Границы и зависимости

- Telegram handlers не содержат business matching или persistence logic.
- grammY `Context` не передаётся в domain.
- Prisma не импортируется в Telegram handlers.
- Provider-specific response schemas остаются внутри adapter; наружу выходит `ProviderTrackMetadata`.
- Redis access сосредоточен в infrastructure adapters, queue implementation и composition root.
- Streaming provider ID хранится в `TrackSource`, но не используется как internal `Track.id`.
- Audio delivery разрешён только через `AudioDeliveryService` и только при `distributionAllowed === true`.

## Startup и shutdown

`bootstrap.ts` валидирует config, проверяет PostgreSQL и Redis, создаёт queue/worker, HTTP server и bot. При placeholder token инфраструктура запускается, но polling пропускается.

На `SIGTERM`/`SIGINT` последовательно останавливаются Telegram polling, HTTP server, BullMQ, Redis и Prisma. Ошибки каждого шага логируются, не прерывая остальные cleanup operations.

## Известные архитектурные ограничения

- Queue worker не отделён от bot process.
- Связанные user/history/analytics writes не объединены одной общей database transaction.
- Нет production audio provider и UI/API для управления `AudioSource`.
- Нет webhook transport.
- Нет отдельного provider-level rate limiter; реализован user-level Telegram rate limiter и bounded Spotify retry.

См. также [Track resolution](./TRACK_RESOLUTION.md), [Analytics](./ANALYTICS.md) и [Audio delivery](./AUDIO_DELIVERY.md).
