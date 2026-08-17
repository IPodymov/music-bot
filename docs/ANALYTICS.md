# Analytics и история

## Состояние

- Raw `SearchEvent` persistence — **Status: implemented**.
- Per-user unique track history — **Status: implemented**.
- `TrackStats` rolling aggregates через BullMQ — **Status: implemented**.
- DAU/WAU/MAU, retention, top tracks/artists и dashboards — **Status: planned**; готовых queries/endpoints нет.

В коде нет отдельного domain event с именем `TrackRequested`. Фактический use case — `AnalyticsService.record()`, который создаёт `SearchEvent`, сохраняет его и при наличии `trackId` ставит aggregation job.

## Raw events

Фактический application type:

```ts
type SearchEvent = {
  id: string;
  userId: string;
  trackId?: string;
  inputType: InputType;
  inputProvider?: ProviderName;
  inputHash: string;
  status: SearchStatus;
  latencyMs: number;
  createdAt: Date;
};
```

`id` — UUID. `inputHash` вычисляется как SHA-256 от canonical URL или trimmed/normalized text input. Полный raw input в `search_events` не сохраняется.

Событие записывается после завершения resolution/audio attempt, включая application errors после успешного user upsert. Если user upsert или database connection падают до этой точки, гарантировать `SearchEvent` невозможно.

## Search statuses

TypeScript объявляет:

| Status | Значение |
| --- | --- |
| `resolved` | Общий успешный resolution status; объявлен, но текущий `TrackRequestService` его не эмитит |
| `not_found` | `TrackNotFoundError` |
| `provider_error` | Provider/application/unknown failure |
| `invalid_input` | `InvalidInputError` |
| `audio_unavailable` | Track найден, но разрешённое аудио не доставлено |
| `delivered` | Track найден и audio отправлено |

На успешном текущем user flow terminal status всегда `audio_unavailable` или `delivered`.

## User history

`UserTrackHistory` отделён от raw events. На первую успешную resolution создаётся строка `(userId, trackId)`; повторный запрос атомарно:

- обновляет `lastRequestedAt`;
- увеличивает `requestCount`;
- сохраняет исходный `firstRequestedAt`.

`/history` возвращает последние 10 unique tracks. Repository поддерживает cursor `before` и `nextCursor`, но Telegram pagination пока не реализована.

History записывается после успешного canonical resolution и до audio delivery. Failed/invalid/provider-error requests в history не попадают, но должны попасть в raw events, если analytics persistence доступна.

## Aggregates

После записи event с `trackId` `AnalyticsService` добавляет job `refresh-track-stats` в queue `analytics-aggregation`:

```ts
{ trackId: string /* UUID */ }
```

Job ID равен `SearchEvent.id`, что защищает от duplicate enqueue. Options:

- attempts: 3;
- exponential backoff: 500 ms;
- worker concurrency: 2;
- keep last 100 completed и 500 failed jobs.

Worker пересчитывает агрегаты из `search_events`, а не инкрементирует необратимый counter:

- `searches1h`;
- `searches24h`;
- `searches7d`;
- `uniqueUsers24h`;
- `uniqueUsers7d`;
- `trendScore = searches1h * 4 + searches24h + uniqueUsers24h * 2`.

Windows строятся от worker `new Date()` и используют границы `>= now - window`.

## Метрики

`/metrics` экспортирует, среди прочего:

- `track_resolution_total`;
- `track_resolution_failed_total`;
- `track_match_confidence_count` / `_sum`;
- `queue_depth`;
- `queue_job_duration_count` / `_sum`.

Metrics находятся в памяти process и сбрасываются при restart. `TrackStats` и raw events сохраняются в PostgreSQL.

## Privacy

Сохраняются:

- internal user UUID;
- Telegram ID и optional language в `User`;
- track/provider classification;
- SHA-256 input hash;
- status, latency и timestamps.

Не следует добавлять raw messages, access tokens, provider payloads с credentials или Telegram credentials в analytics/logs. SHA-256 частого запроса допускает dictionary guessing и не должен считаться анонимизацией.

Готовые DAU/retention/reporting queries отсутствуют; raw schema только позволяет реализовать их позже. Подробнее: [Database](./DATABASE.md), [Security](./SECURITY.md).
