# Тестирование

## Tooling

**Status: implemented для unit/boundary tests.** Используется Vitest с Node environment. Тесты находятся в `tests/*.test.ts`. Внешние provider APIs, Telegram, Redis и PostgreSQL не вызываются из unit tests.

Команды:

```bash
npm test
npm run test:watch
npm run typecheck
npm run lint
npm run check
npm run build
```

`npm run check` выполняет typecheck, lint и tests; build запускается отдельно. Coverage reporters указаны в `vitest.config.ts`, но отдельного coverage script и threshold нет.

## Current test areas

| File | Boundary | Реальное покрытие |
| --- | --- | --- |
| `input-classifier.test.ts` | domain | 6 provider URL types, text, short Spotify classification, invalid/non-HTTPS/credential URLs, query cleanup, length limit |
| `canonical-matcher.test.ts` | domain | ISRC, source ID, normalized identity, missing ISRC, duration mismatch, artist mismatch, live/remaster separation |
| `rate-limiter.test.ts` | application/infrastructure port | within limit, over limit, window reset с in-memory store |
| `idempotency-store.test.ts` | Redis adapter boundary | `SET NX EX` behavior с mocked Redis |
| `history-repository.test.ts` | Prisma adapter boundary | upsert create/update arguments с mocked Prisma client |
| `audio-delivery-service.test.ts` | application | fail-closed permission, Telegram `file_id`, temp cleanup on failure |
| `spotify-provider.test.ts` | provider contract | URL parsing, missing config, successful mapping, invalid response с mocked `fetch` |
| `config.test.ts` | config | missing required env и defaults |
| `metrics.test.ts` | observability | zero metrics и rendered labels/counters/summaries |

Текущий suite содержит 36 tests в 9 files на момент создания документации.

## Что считается unit/contract test

- Domain tests используют реальные pure functions/classes.
- Provider tests mock-ят только `fetch` и cache boundary.
- Redis/Prisma tests проверяют adapter calls через typed mocks.
- Audio tests используют fake repositories/provider/gateway и настоящий temporary filesystem.

`history-repository.test.ts` не является настоящим PostgreSQL integration test, несмотря на проверку Prisma adapter.

## Не покрыто

**Status: planned.** В repository отсутствуют:

- tests против реального PostgreSQL container;
- tests против реального Redis/BullMQ;
- full `TrackRequestService` application flow tests;
- grammY `handleUpdate`/Telegram response tests;
- health server HTTP tests;
- queue retry/reconciliation tests;
- Docker end-to-end test script;
- Railway smoke tests;
- webhook tests, поскольку webhook не реализован;
- production audio provider/security tests, поскольку provider отсутствует.

Ранее Docker/BullMQ могли проверяться вручную, но такие проверки не являются частью автоматического suite.

## Test rules для изменений

1. External APIs заменяйте mocks/fixtures на provider boundary.
2. Для matcher проверяйте не только выбранный Track, но и `confidence`/`matchMethod`.
3. Для нового URL добавляйте valid, tracking, invalid host/protocol/credentials cases.
4. Для migration добавляйте настоящий PostgreSQL integration test, если инфраструктура тестов появится.
5. Для audio source обязательны negative rights, size, MIME, redirect/SSRF, cleanup и idempotency cases.

Подробнее: [Development](./DEVELOPMENT.md), [Track resolution](./TRACK_RESOLUTION.md), [Security](./SECURITY.md).
