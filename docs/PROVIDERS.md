# Music providers

## Provider contract

```ts
interface MusicMetadataProvider {
  readonly name: ProviderName;
  canHandle(input: string): boolean;
  resolve(input: string): Promise<ProviderTrackMetadata>;
}

interface TrackSearchProvider {
  search(query: string): Promise<ProviderTrackMetadata[]>;
}
```

Provider-specific payloads не выходят за adapter boundary. Общая Zod schema требует provider, external track ID, title и хотя бы одного artist; album, duration и ISRC optional.

## Status matrix

| Provider | Status | URL classification | Metadata resolution | Text search | Audio acquisition |
| --- | --- | --- | --- | --- | --- |
| Spotify | implemented | yes | yes | yes | no |
| Apple Music | partial | yes | stub | no | no |
| Deezer | partial | yes | stub | no | no |
| Tidal | partial | yes | stub | no | no |
| YouTube Music | partial | yes | stub | no | no |
| SoundCloud | partial | yes | stub | no | no |
| Yandex Music | planned/not implemented | no | no | no | no |

Streaming services используются только как metadata/catalog providers. Ни один adapter не извлекает audio streams.

## Spotify

**Status: implemented.**

Supported canonical input:

```text
https://open.spotify.com/track/{22-character-track-id}
```

`spotify.link` и `spoti.fi` находятся в classifier allowlist, но resolver не следует redirects и `SpotifyProvider.canHandle()` их отклоняет. Album, playlist и episode URLs не поддерживаются.

Authentication: Spotify **Client Credentials Flow**.

Environment:

- `SPOTIFY_CLIENT_ID`;
- `SPOTIFY_CLIENT_SECRET`;
- `PROVIDER_REQUEST_TIMEOUT_MS`;
- `PROVIDER_CACHE_TTL_SECONDS`.

Capabilities:

- `GET /v1/tracks/{id}` metadata;
- `GET /v1/search?type=track&limit=5` для text query;
- Zod validation официальных responses;
- mapping в provider-neutral metadata;
- access-token и track metadata cache в Redis;
- metrics запросов, ошибок и latency.

Cache keys:

```text
provider:spotify:access-token
track:provider:spotify:{trackId}
```

Access token TTL равен `max(60, expires_in - 60)`. Track metadata использует `PROVIDER_CACHE_TTL_SECONDS`.

HTTP behavior:

- два attempts максимум;
- timeout применяется к каждому attempt;
- retry только для HTTP 429, HTTP 5xx и network failures;
- exponential backoff с jitter;
- `Retry-After` учитывается, но ожидание ограничено 2 секундами;
- validation/4xx errors не retry-ятся.

Known limitations:

- Spotify account/application access и quota requirements контролируются Spotify;
- Development Mode может вернуть HTTP 403, в том числе когда owner account не соответствует актуальным требованиям;
- отдельный Spotify concurrency/rate limiter не реализован;
- cache hit не экспортируется как отдельный analytics field;
- adapter не получает и не распространяет audio.

## Apple Music

**Status: partial.**

Allowlisted hosts: `music.apple.com`, `itunes.apple.com`. Query parameter `i` сохраняется при canonicalization.

`AppleMusicProvider` является `NotConfiguredProvider`: URL распознаётся, но `resolve()` возвращает `ProviderNotConfiguredError`. `APPLE_MUSIC_TEAM_ID`, `APPLE_MUSIC_KEY_ID`, `APPLE_MUSIC_PRIVATE_KEY` валидируются как optional config, но пока не используются.

## Deezer

**Status: partial.**

Allowlisted hosts: `deezer.com`, `www.deezer.com`. Adapter — typed stub. `DEEZER_APP_ID` и `DEEZER_APP_SECRET` parsed, но не используются.

## Tidal

**Status: partial.**

Allowlisted hosts: `tidal.com`, `www.tidal.com`, `listen.tidal.com`. Adapter — typed stub. Tidal credentials отсутствуют в config schema.

## YouTube Music

**Status: partial.**

Allowlisted host: `music.youtube.com`; query parameter `v` сохраняется. Adapter — typed stub. Audio/video extraction не реализуется.

## SoundCloud

**Status: partial.**

Allowlisted hosts: `soundcloud.com`, `www.soundcloud.com`. Adapter — typed stub. `SOUNDCLOUD_CLIENT_ID` parsed, но не используется.

## Error handling

`ProviderError` содержит:

- machine-readable `code`;
- `provider`;
- `retryable`;
- safe Telegram message.

Основные codes текущего Spotify adapter:

- `PROVIDER_NOT_CONFIGURED`;
- `PROVIDER_HTTP_{status}`;
- `PROVIDER_INVALID_RESPONSE`;
- `PROVIDER_NETWORK_ERROR`.

`ProviderNotConfiguredError` наследует `ProviderError` и возвращает отдельное пользовательское сообщение. Полные provider responses и access tokens не логируются.

## Добавление provider

1. Добавьте `ProviderName` и input type только если provider новый.
2. Расширьте exact hostname allowlist и functional query parameters.
3. Реализуйте adapter с Zod validation, timeout, bounded retry и cache policy.
4. Верните только `ProviderTrackMetadata`.
5. Зарегистрируйте adapter в `bootstrap.ts`.
6. Добавьте URL и contract tests.
7. Отдельно проведите content-rights review; metadata API не даёт права скачивать audio.

Подробнее: [Track resolution](./TRACK_RESOLUTION.md), [Security](./SECURITY.md), [Troubleshooting](./TROUBLESHOOTING.md).
