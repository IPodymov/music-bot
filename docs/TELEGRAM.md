# Telegram interface

## Runtime mode

**Status: implemented.** Bot построен на grammY и использует long polling через `bot.start()`. Webhook transport отсутствует. Long polling не требует публичного URL и подходит для local Docker development.

Если `TELEGRAM_BOT_TOKEN=PUT_REAL_TOKEN_HERE`, infrastructure и health server запускаются, но polling намеренно пропускается с event `telegram_polling_skipped`.

## Commands

### `/start`

Возвращает короткую инструкцию: отправить streaming URL или запрос `исполнитель — трек`.

### `/help`

Показывает основной формат запроса и команды `/history`, `/help`.

### `/history`

Upsert-ит пользователя и возвращает последние 10 уникальных tracks, отсортированных по `lastRequestedAt DESC`. Application/repository API поддерживает cursor `before`, но Telegram pagination UI пока отсутствует.

## Основной сценарий

```mermaid
flowchart TD
    U[Text message] --> C[Request context + requestId]
    C --> I[Redis update_id claim]
    I --> R[Redis user rate limit]
    R --> H[Thin message handler]
    H --> A[TrackRequestService]
    A --> V[InputClassifier]
    V --> T[TrackResolver]
    T --> P[Provider metadata]
    T --> M[Canonical matching + persistence]
    A --> HIST[UserTrackHistory]
    A --> AUDIO[AudioDeliveryService]
    A --> EVENT[SearchEvent + BullMQ]
    AUDIO --> SEND[sendAudio when allowed]
    A --> REPLY[Metadata text reply]
```

Фактический порядок cross-cutting middleware:

1. `requestContextMiddleware` создаёт UUID `requestId` и start time;
2. `idempotencyMiddleware` claims Telegram `update_id`;
3. `rateLimitMiddleware` проверяет Telegram user;
4. command или text handler вызывает application service;
5. error middleware отправляет безопасное сообщение;
6. request middleware записывает terminal structured log и `bot_updates_total`.

Rate limiting применяется ко всем updates с `context.from`, включая команды.

## Transport boundary

`track-request-handler.ts` передаёт в application только scalar values: Telegram user ID, language, recipient chat ID, text, request ID и update ID. grammY objects не становятся domain entities.

После успешного use case handler форматирует metadata response. Если `AudioDeliveryService` отправляет аудио, `sendAudio` происходит внутри application flow до текстового metadata reply.

## Idempotency

`TelegramUpdateIdempotencyStore` выполняет Redis command с семантикой:

```text
SET telegram:update:{update_id} processing EX {IDEMPOTENCY_TTL_SECONDS} NX
```

Первый claim продолжает pipeline, повторный update помечается `duplicate` и игнорируется. Default TTL — 86400 секунд.

Текущее ограничение: key создаётся до business processing и не имеет отдельного completed/failed state. Поэтому failed update с тем же `update_id` не будет повторно обработан до истечения TTL.

## Rate limiting

Fixed-window counter хранится под `rate-limit:user:{telegramUserId}`. Первый increment выставляет expiry; default — 10 updates за 30 секунд. При превышении пользователь получает сообщение `Слишком много запросов. Попробуйте немного позже.`

## Responses и errors

Application errors отображаются на безопасные русские сообщения:

- `InvalidInputError` — запрос не распознан;
- `TrackNotFoundError` — нет уверенного результата;
- `ProviderNotConfiguredError` — adapter не настроен;
- `ProviderError` — provider временно недоступен;
- `RateLimitError` — превышен лимит;
- `AudioUnavailableError` — нет разрешённого файла.

Stack traces и provider credentials пользователю не возвращаются. Неизвестная ошибка отображается как `Что-то пошло не так. Попробуйте позже.`

## Bot command registration

После успешного старта polling приложение вызывает `setMyCommands` для `/start`, `/history`, `/help`. Ошибка регистрации command menu логируется, но не останавливает polling.

## Диагностика

Ищите events `telegram_bot_started`, `bot_update_processed`, `bot_update_failed`, `telegram_update_duplicate`. Подробнее: [Troubleshooting](./TROUBLESHOOTING.md) и [Security](./SECURITY.md).
