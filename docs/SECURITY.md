# Security и compliance

## Secrets

`.env` и `.env.production` существуют только локально и исключены из Git и Docker build context. `.env.development` также игнорируется, но фактически отсутствует.

Нельзя коммитить или логировать:

- `TELEGRAM_BOT_TOKEN`;
- provider client secrets и private keys;
- OAuth/access tokens;
- database/Redis URLs с credentials;
- authorization headers;
- пользовательские credentials.

Pino logger redacts известные token/secret/password paths, включая Telegram/Spotify/Apple secret names и authorization headers. Это дополнительная защита, а не разрешение логировать config objects.

## Input validation

`InputClassifier` ограничивает длину, trim-ит input и разделяет known HTTPS URL, text query и unknown input. Provider responses валидируются Zod. BullMQ track stats payload также валидируется Zod UUID schema.

## URL handling

Текущий URL parser:

- принимает только `https:`;
- запрещает embedded username/password;
- запрещает explicit custom port;
- использует exact hostname allowlist;
- нормализует trailing dot;
- удаляет fragment и неразрешённые query parameters;
- не принимает произвольные URLs.

Allowlist включает только catalog hosts, перечисленные в [Providers](./PROVIDERS.md).

## SSRF

Текущий Spotify adapter не fetch-ит user URL: из validated canonical URL извлекается 22-character ID, после чего запрос отправляется на hardcoded `accounts.spotify.com` и `api.spotify.com`. Остальные adapters не выполняют network calls.

Production audio downloader отсутствует. Поэтому DNS resolution, private-IP rejection, redirect revalidation и connection pinning сейчас не реализованы. Они обязательны до добавления provider, который будет получать файлы по network location. Нельзя превращать `externalId` или Telegram message в unrestricted download URL.

## Rate limiting и abuse controls

Redis fixed-window limiter по Telegram user ID имеет configurable count/window. Telegram updates claims через Redis `SET NX EX`, что уменьшает duplicate processing.

Ограничения:

- нет provider-specific token bucket/concurrency limiter;
- idempotency key не различает processing/completed/failed;
- нет IP-based controls, поскольку вход идёт через long polling Telegram, а не public webhook.

## Provider credentials

Все credentials читаются только через `loadConfig()`. Spotify использует Client Credentials Flow; access token кешируется в Redis и не должен попадать в logs. Callback/user OAuth в текущем flow отсутствует.

## Logging и privacy

Structured request logs содержат при наличии:

- `requestId`;
- Telegram `update_id`;
- internal user ID;
- provider;
- track ID;
- latency и status.

Raw user input не логируется. Telegram ID хранится в PostgreSQL для identity и используется в Redis rate-limit key; в request logs после user upsert применяется internal UUID.

`SearchEvent.inputHash` уменьшает raw-data retention, но обычный SHA-256 не является необратимой анонимизацией для популярных запросов.

## Audio downloads

`AudioDeliveryService` требует `distributionAllowed=true`. Catalog match, ISRC или provider ID не доказывают наличие прав.

Текущий generic temporary-file path проверяет файл только после завершения `downloadToFile`. До production activation необходимы:

- explicit source and domain allowlist;
- DNS/private-network/redirect protection;
- streaming byte limit и timeouts;
- MIME, signature, codec и duration validation;
- повторная проверка rights непосредственно перед send;
- provenance, territory, expiry и takedown state;
- isolated non-root worker и cleanup reconciliation.

## Container security

Runtime image запускается пользователем `musicbot`, а не root. В image не копируются `.env` files и dev dependencies. `/tmp` в Compose — ограниченный tmpfs. PostgreSQL и Redis ports не публикуются на host.

## Compliance boundary

Проект нельзя использовать для:

- DRM bypass;
- stream ripping;
- extraction защищённых media URLs;
- обхода authentication или paid subscription;
- неразрешённого копирования и распространения;
- маскировки перечисленного поведения.

Streaming URLs являются identifiers и источниками metadata. Отправка файла разрешена только из independently authorized `AudioSource`.

## Known gaps

- `AudioSource` не хранит license provenance, territory, expiry или revocation reason.
- Нет takedown process и source kill switch.
- Нет automated secret scanning script в `package.json`.
- Нет negative network security tests, поскольку downloader отсутствует.
- Нет external monitoring/authentication перед `/metrics`; endpoint доступен всем, кто может подключиться к service port.

Подробнее: [Audio delivery](./AUDIO_DELIVERY.md), [Configuration](./CONFIGURATION.md), [Deployment](./DEPLOYMENT.md).
