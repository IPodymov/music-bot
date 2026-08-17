# База данных

## Общая информация

**Status: implemented.** Проект использует PostgreSQL через Prisma 6.12.0. Source of truth — `prisma/schema.prisma`; текущая история содержит одну initial migration `20260817000000_init`.

Internal primary keys — UUID strings. Telegram ID хранится отдельно как `BigInt` и не является primary key.

## ER diagram

```mermaid
erDiagram
    User ||--o{ SearchEvent : creates
    User ||--o{ UserTrackHistory : has
    Album o|--o{ Track : contains
    Track ||--o{ TrackArtist : credits
    Artist ||--o{ TrackArtist : participates
    Track ||--o{ TrackSource : identifies
    Track o|--o{ SearchEvent : referenced_by
    Track ||--o{ UserTrackHistory : appears_in
    Track ||--o| TrackStats : aggregates
    Track ||--o{ AudioSource : offers

    User {
      string id PK
      bigint telegramId UK
      string language
      datetime createdAt
      datetime lastSeenAt
    }
    Track {
      string id PK
      string title
      string normalizedTitle
      int durationMs
      string isrc
      string albumId FK
    }
    TrackSource {
      string id PK
      string trackId FK
      string provider
      string providerTrackId
      string canonicalUrl
      json metadataJson
    }
    AudioSource {
      string id PK
      string trackId FK
      string provider
      string externalId
      string telegramFileId
      boolean distributionAllowed
    }
```

## Models

### `User` → `users`

Назначение: internal identity Telegram-пользователя.

- PK: `id`, UUID.
- `telegramId`: unique `BigInt`.
- `language`: optional Telegram language code.
- `createdAt`, `lastSeenAt`; `lastSeenAt` обновляется Prisma через `@updatedAt` и явно при upsert.
- Relations: `SearchEvent[]`, `UserTrackHistory[]`.
- Delete: user cascade-deletes search events и history.

### `Artist` → `artists`

Назначение: нормализованный артист для many-to-many track credits.

- PK: `id`.
- `normalizedName`: unique; repository использует его для upsert.
- Index: `name`.
- Relation: `TrackArtist[]`.

Одинаковые normalized names считаются одним `Artist`; отдельной disambiguation model нет.

### `Album` → `albums`

Назначение: optional album для `Track`.

- PK: `id`.
- `title` индексирован, но не unique.
- Relation: `Track[]`.
- При удалении album поле `Track.albumId` становится `NULL`.

### `Track` → `tracks`

Назначение: persistent representation `CanonicalTrack`.

- PK: internal UUID `id`.
- Metadata: `title`, `normalizedTitle`, optional `durationMs`, optional normalized `isrc`.
- Optional FK `albumId`.
- Indexes: `isrc`, `normalizedTitle`.
- Relations: artists, provider sources, search events, history, audio sources и optional one-to-one stats.

`isrc` не unique: repository выбирает самую раннюю запись при совпадении. Provider ID не является `Track.id`.

### `TrackArtist` → `track_artists`

Назначение: ordered many-to-many relation Track ↔ Artist.

- Composite PK: `(trackId, artistId)`.
- Unique: `(trackId, position)`.
- Оба FK удаляются cascade вместе с Track или Artist.

### `TrackSource` → `track_sources`

Назначение: связь canonical track с внешней каталоговой записью.

- PK: `id`.
- FK: `trackId`, cascade delete.
- `provider`, `providerTrackId`, optional `canonicalUrl`.
- `metadataJson`: provider-neutral metadata snapshot, сериализованный repository.
- Unique invariant: `(provider, providerTrackId)`.
- Index: `trackId`.

### `SearchEvent` → `search_events`

Назначение: append-oriented raw analytics event.

- PK: `id`, создаётся application service.
- Required FK `userId`; optional FK `trackId`.
- `inputType`, optional `inputProvider`, `status`, `latencyMs`.
- `inputHash`: SHA-256 normalized input; raw query в таблицу не записывается.
- Indexes: `(userId, createdAt)`, `(trackId, createdAt)`, `(status, createdAt)`.
- Delete: user cascade-deletes event; при удалении track `trackId` становится `NULL`.

`inputType` и `status` хранятся как strings, а не PostgreSQL enums; допустимые значения контролируются TypeScript.

### `UserTrackHistory` → `user_track_history`

Назначение: одна агрегированная строка на пару user/track.

- Composite PK: `(userId, trackId)` — одновременно unique invariant.
- `firstRequestedAt`, `lastRequestedAt`, `requestCount`.
- Index: `(userId, lastRequestedAt)` для `/history`.
- Repeat request выполняет atomic Prisma increment `requestCount`.
- Оба FK используют cascade delete.

### `TrackStats` → `track_stats`

Назначение: rebuildable analytics aggregates.

- PK и FK: `trackId`, one-to-one с `Track`, cascade delete.
- Windows: `searches1h`, `searches24h`, `searches7d`, `uniqueUsers24h`, `uniqueUsers7d`.
- `trendScore = searches1h * 4 + searches24h + uniqueUsers24h * 2`.
- `updatedAt` обновляется при BullMQ upsert.

### `AudioSource` → `audio_sources`

Назначение: provenance и permission state разрешённого audio source.

- PK: `id`.
- FK: `trackId`, cascade delete.
- `provider`, opaque `externalId`, optional Telegram `telegramFileId`.
- `distributionAllowed` default `false`.
- Unique: `(provider, externalId)`.
- Index: `(trackId, distributionAllowed)`.

Repository возвращает только rows с `distributionAllowed=true` и предпочитает source с уже известным `telegramFileId`.

## Timestamps

Application создаёт JavaScript `Date` и использует UTC calculations для analytics windows. Initial PostgreSQL migration создаёт `TIMESTAMP(3)` columns без timezone; production database/session timezone следует держать в UTC, чтобы не получить неоднозначную интерпретацию.

## Transactions и concurrency

Создание Track, Album, Artists, TrackArtist и первого TrackSource выполняется в одной Prisma transaction. Unique conflict по source (`P2002`) обрабатывается повторным чтением существующего track. History increment выполняется одним upsert.

User upsert, track/history, audio и analytics не объединены общей transaction: частичный infrastructure failure между use cases возможен.

## Migrations

Development:

```bash
npm run prisma:migrate
npm run prisma:generate
npm run prisma:validate
```

Production/container startup:

```bash
npm run prisma:migrate:deploy
```

Docker entrypoint выполняет эквивалентный `npx prisma migrate deploy` перед запуском приложения.

> Existing applied migration files must not be edited. Create a new migration instead.

Подробнее: [Development](./DEVELOPMENT.md) и [Deployment](./DEPLOYMENT.md).
