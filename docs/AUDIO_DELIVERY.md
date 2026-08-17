# Audio delivery

## Состояние

**Status: partial.** `AudioDeliveryService`, Prisma repository и Telegram gateway реализованы. Однако `bootstrap.ts` создаёт `AuthorizedAudioProviderRegistry([])`: production provider, способный законно получить файл, отсутствует. Поэтому обычный resolved track возвращает metadata и сообщение `Аудиофайл для этого трека сейчас недоступен.`

Уже сохранённый разрешённый Telegram `file_id` может быть повторно отправлен, если соответствующий `AudioSource` существует в PostgreSQL с `distributionAllowed=true`.

## Data model

```ts
type AudioSource = {
  id: string;
  trackId: string;
  provider: string;
  externalId: string;
  telegramFileId?: string;
  distributionAllowed: boolean;
};
```

`provider` здесь означает отдельный разрешённый audio provider, а не автоматически Spotify/Apple Music/etc. Catalog metadata не является правом на распространение.

## Flow

```mermaid
flowchart TD
    TRACK[CanonicalTrack ID] --> LOOKUP[AudioSourceRepository.findDistributable]
    LOOKUP --> ALLOWED{Source exists and<br/>distributionAllowed=true?}
    ALLOWED -- no --> META[Return false; metadata fallback]
    ALLOWED -- yes --> FILEID{telegramFileId exists?}
    FILEID -- yes --> REUSE[sendAudio file_id]
    FILEID -- no --> PROVIDER{Authorized provider registered?}
    PROVIDER -- no --> META
    PROVIDER -- yes --> TEMP[downloadToFile into unique temp path]
    TEMP --> CHECK[stat: regular, >0, <= AUDIO_MAX_BYTES]
    CHECK --> SEND[sendAudio temporary file]
    SEND --> SAVE[save Telegram file_id]
    SAVE --> CLEAN[delete temporary file in finally]
```

## Telegram `file_id` reuse

`PrismaAudioSourceRepository.findDistributable()` фильтрует `distributionAllowed=true` и предпочитает source с `telegramFileId`. `GrammyAudioGateway.sendByFileId()` передаёт ID напрямую в Telegram Bot API.

`file_id` не является правовой лицензией. Если permission снят (`distributionAllowed=false`), repository больше не возвращает source.

## Temporary file path

Для source без `file_id` application:

1. находит `AuthorizedAudioProvider` по `AudioSource.provider`;
2. создаёт `TEMP_AUDIO_DIR` с mode `0700`;
3. генерирует UUID filename с extension `.audio`;
4. вызывает `downloadToFile(externalId, destinationPath)`;
5. проверяет `stat`, ненулевой размер и `AUDIO_MAX_BYTES`;
6. отправляет файл через grammY `InputFile`;
7. сохраняет Telegram `file_id`;
8. удаляет temporary path в `finally`, включая Telegram failure.

Compose монтирует `/tmp` как tmpfs размером 128 MiB. Это временное хранилище, не persistent music library.

## Configuration

| Variable | Default | Usage |
| --- | --- | --- |
| `TEMP_AUDIO_DIR` | `/tmp/musicbot` | Temp directory |
| `AUDIO_MAX_BYTES` | `50000000` | Post-download file-size check |

## Permission behavior

Application fail-closed при отсутствующем source или `distributionAllowed !== true`. `saveTelegramFileId()` также обновляет только source, который всё ещё разрешён.

Текущее ограничение: для длительного download permission не перечитывается непосредственно перед `sendAudio`; post-send save обнаружит revocation, но не предотвращает уже выполненную отправку. Перед production audio integration нужен повторный rights check перед delivery.

## Не реализовано

- production `AuthorizedAudioProvider`;
- UI/API для регистрации и отзыва `AudioSource`;
- provenance/license/territory/expiry fields;
- streaming byte enforcement во время download;
- MIME, magic-byte, codec и duration validation;
- antivirus/media sandbox;
- takedown workflow и per-provider kill switch.

Будущий provider не должен принимать произвольный user URL как `externalId`. Нужны allowlist, SSRF controls, bounded streaming download и подтверждённые права.

## Compliance

Запрещено подключать stream ripping, DRM bypass, extraction защищённых media URLs или обход подписки. Spotify, Apple Music, Deezer, Tidal, YouTube Music и SoundCloud сейчас используются только как catalog identifiers.

Подробнее: [Security](./SECURITY.md), [Providers](./PROVIDERS.md), [Database](./DATABASE.md).
