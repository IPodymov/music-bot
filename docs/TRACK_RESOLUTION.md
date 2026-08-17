# Track resolution

## Pipeline

**Status: implemented для Spotify и text search через Spotify; partial для остальных URLs.**

```mermaid
flowchart TD
    INPUT[Raw text] --> CLASSIFIER[InputClassifier]
    CLASSIFIER --> REGISTRY[ProviderRegistry]
    REGISTRY --> METADATA[ProviderTrackMetadata]
    METADATA --> LOOKUP[ISRC / TrackSource lookup]
    LOOKUP --> MATCHER[CanonicalMatcher]
    MATCHER --> TRACK[CanonicalTrack]
    TRACK --> AVAIL[AudioAvailabilityResolver]
    AVAIL --> RESULT[TrackResolutionResult]
```

`TrackRequestService` добавляет к pipeline user upsert, history, audio delivery, analytics и Telegram-facing result.

## `InputClassifier`

Classifier:

- trim-ит input;
- отклоняет пустой input и строки длиннее `INPUT_MAX_LENGTH`;
- разрешает только `https:` URLs без credentials и custom port;
- использует exact hostname allowlist;
- удаляет fragment и tracking query parameters;
- сохраняет только `i` для Apple Music и `v` для YouTube Music;
- отклоняет URL неизвестного host;
- нормализует whitespace в text query.

Типы:

```ts
type InputType =
  | "spotify_url"
  | "apple_music_url"
  | "deezer_url"
  | "tidal_url"
  | "youtube_music_url"
  | "soundcloud_url"
  | "text_query"
  | "unknown";
```

Allowlisted hosts перечислены в [Providers](./PROVIDERS.md). Spotify short-link hosts распознаются classifier, но текущий `SpotifyProvider` принимает только canonical `open.spotify.com/track/{22-char-id}` и не следует redirect; short URLs сейчас завершаются `InvalidInputError`.

## Provider selection

`ProviderRegistry.get()` выбирает adapter по `ProviderName`, затем обязательно вызывает его `canHandle()`. Text query всегда направляется в configured `TrackSearchProvider`; сейчас это `SpotifyProvider`.

Provider-specific JSON валидируется Zod внутри adapter и преобразуется в:

```ts
type ProviderTrackMetadata = {
  provider: ProviderName;
  providerTrackId: string;
  canonicalUrl?: string;
  title: string;
  artists: string[];
  album?: string;
  durationMs?: number;
  isrc?: string;
};
```

## `CanonicalTrack`

Фактическая domain model:

```ts
type CanonicalTrack = {
  id: string;
  title: string;
  normalizedTitle: string;
  artists: { id: string; name: string }[];
  album?: { id: string; title: string };
  durationMs?: number;
  isrc?: string;
  sources?: { provider: string; providerTrackId: string }[];
};
```

`id` создаётся приложением/базой и не равен Spotify, Apple Music или другому catalog ID. External IDs сохраняются как `TrackSource`, что позволяет связать несколько catalog records с одним Track.

## Canonical lookup order

`TrackResolver.resolveCanonical()` использует порядок:

1. `TrackRepository.findByIsrc()` с normalization ISRC;
2. known unique `(provider, providerTrackId)`;
3. до 20 title candidates и `CanonicalMatcher`;
4. создание нового Track и TrackSource, если match отсутствует.

При ISRC/matcher match новый provider source прикрепляется к существующему track. Source unique conflict при concurrent create обрабатывается повторным чтением.

## Normalization

`normalizeTrackText()` применяет Unicode NFKD, удаляет diacritics, приводит к lowercase, заменяет `feat`/`ft` на `featuring`, заменяет punctuation пробелами и схлопывает whitespace. `normalizeIsrc()` оставляет alphanumeric characters и приводит к uppercase.

## `CanonicalMatcher`

Решение возвращает `track`, `confidence` и `matchMethod`.

| Signal | Method | Confidence / rule |
| --- | --- | --- |
| Exact normalized ISRC | `exact_isrc` | `1.0` |
| Known provider/source ID | `provider_id` | `0.99` |
| Exact normalized title + overlapping artist | `normalized_identity` | `0.94` при duration diff ≤4 s; `0.82` при diff 4–10 s; `0.86` без полной duration |
| Similar title + overlapping artist | `fuzzy` | Jaccard ≥0.72; score capped at `0.79` |

Duration difference больше 10 секунд отклоняет identity candidate. Любой candidate без совпадающего normalized artist отклоняется.

## Track versions

Matcher строит version signature и требует её точного совпадения. Распознаются английские markers:

- `remaster` / `remastered`;
- `live`;
- `acoustic`;
- `remix`;
- `radio edit`;
- `sped up`;
- `slowed`;
- `instrumental`.

Original с пустой signature не объединяется с отмеченной версией. Текущее ограничение: локализованные и нестандартные version labels не распознаются.

## Text search confidence

Для запроса `artist - title` Spotify search возвращает до 5 tracks. Exact normalized title даёт 0.6, exact artist — 0.4; partial token overlap даёт меньший score. Результат ниже 0.6 отклоняется.

Если delimiter отсутствует, выбирается первый provider result с confidence 0.65. Это менее точный fallback и явно отражается в итоговом `matchConfidence`.

Итоговый `matchMethod` составной, например `provider_url:exact_isrc` или `provider_search:created`. Итоговая confidence — минимум discovery confidence и canonical match confidence.

## Persistence и result

Новый track создаётся transactionally вместе с album lookup/create, artist upserts, ordered credits и первым source. `TrackResolutionResult` также содержит `audioAvailable`, вычисленный через `AudioAvailabilityResolver`.

Подробнее: [Providers](./PROVIDERS.md), [Database](./DATABASE.md), [Audio delivery](./AUDIO_DELIVERY.md).
