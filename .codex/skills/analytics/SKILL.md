---
name: analytics
description: Add privacy-conscious product analytics for track requests and resolution quality. Use when emitting analytics events, storing raw searches, building TrackStats aggregates, trends, retention, success-rate, latency, provider, artist, or track reports.
---

# Analytics

Model analytics as internal application events within the modular monolith; do not introduce a separate analytics service or broker by default.

## Emit the core event

Emit one `TrackRequested` event per accepted request with a stable event ID and occurrence time:

```ts
type TrackRequested = {
  eventId: string;
  event: "track_requested";
  userId: string;
  trackId?: string;
  provider?: string;
  cached: boolean;
  latencyMs: number;
  occurredAt: Date;
};
```

Record the terminal status separately or extend the versioned event when success/failure analysis requires it. Make consumers idempotent. Store raw `SearchEvent` records separately from derived aggregates.

## Support product questions

Keep the raw data sufficient to calculate:

- DAU, WAU, MAU, and D1/D7/D30 retention.
- Requests per user, unique tracks, and repeat-search rate.
- Top tracks and artists, plus provider distribution.
- Search success rate and end-to-end resolution latency.

Maintain `TrackStats` windows when needed:

```text
searches_1h, searches_24h, searches_7d
unique_users_24h, unique_users_7d
trend_score
```

Define window boundaries, UTC semantics, deduplication, and late-event behavior before implementing an aggregate. Prefer repeatable SQL/jobs over counters that cannot be rebuilt.

Start recommendation logic with explainable recency, frequency, uniqueness, and user-history signals. Do not add ML initially. Collect no user attribute unless a named product metric requires it; use internal user IDs and avoid raw query/URL retention when hashes or classified fields suffice.
