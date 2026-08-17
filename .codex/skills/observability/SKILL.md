---
name: observability
description: Make bot, resolution, provider, audio, and BullMQ paths diagnosable. Use when adding runtime behavior, structured logs, request context, metrics, queue instrumentation, latency tracking, alerts, or machine-readable operational errors.
---

# Observability

Use one structured logger and central instrumentation helpers. Do not use scattered `console.log` calls.

## Carry request context

Attach these fields when available and propagate them through use cases, provider calls, and queue jobs:

```text
requestId
userId (internal)
provider
trackId (optional)
latencyMs
status
```

Use stable event names and low-cardinality field values. Do not log PII, raw user inputs, tokens, authorization headers, or full provider/Telegram payloads unless strictly necessary and safely redacted.

## Instrument core behavior

Expose counters/histograms/gauges for:

```text
bot_updates_total
track_resolution_total
track_resolution_failed_total
provider_requests_total
provider_errors_total
provider_latency_ms
track_match_confidence
audio_delivery_total
audio_delivery_failed_total
queue_depth
queue_job_duration
```

Label metrics only with bounded dimensions such as provider, status, error code, match method, and queue. Never label by user ID, request ID, URL, query text, or track ID.

## Structure errors

Give operational errors stable machine-readable codes and safe metadata:

```ts
class ProviderError extends Error {
  code: string;
  provider: string;
  retryable: boolean;
}
```

Preserve causes internally without leaking secrets to bot replies. Log a terminal failure once at its handling boundary; avoid duplicate stack traces at every layer. Measure end-to-end latency separately from provider latency and queue wait/run time.
