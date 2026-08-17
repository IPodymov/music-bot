---
name: telegram-bot
description: Implement the grammY Telegram transport for the music resolver. Use when changing bot commands, update handlers, middleware, idempotency, rate limits, queues, replies, sendAudio, or Telegram file_id reuse.
---

# Telegram Bot

## Handle updates

1. Use grammY and keep each handler limited to validation, Telegram-to-application mapping, use-case invocation, and response mapping.
2. Convert Telegram updates into application commands/queries. Never pass grammY context or Telegram API objects into domain entities.
3. Attach a correlation/request ID at ingress and propagate it through application calls and BullMQ jobs.
4. Make update handling idempotent using a stable Telegram update/message key; repeated delivery must not duplicate history, jobs, or audio sends.
5. Apply user/chat rate limiting and explicit abuse responses before expensive work.

## Centralize cross-cutting behavior

- Register one error middleware that maps machine-readable application errors to safe user messages.
- Register one structured logging middleware; do not scatter ad hoc update logging.
- Acknowledge or reply promptly. Put slow or failure-prone resolution work in BullMQ rather than blocking the update loop.
- Keep queue job payloads small, versionable, and free of Telegram context objects.
- Call `sendAudio` only through a dedicated application service. Require distribution authorization there and reuse a known Telegram `file_id` only for content still allowed to be distributed.

## Preserve user flows

Support `/start`, `/history`, and `/help`, while keeping the primary commandless flow:

```text
URL or text -> resolve Track -> return result
```

Keep Telegram-specific formatting, limits, and localization in the transport layer; keep track resolution and delivery eligibility in application/domain code.
