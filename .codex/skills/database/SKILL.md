---
name: database
description: Design and evolve PostgreSQL persistence for tracks, users, history, analytics, and audio sources. Use when changing ORM models, repositories, constraints, indexes, transactions, migrations, URL storage, or hot query paths.
---

# Database

Use PostgreSQL through repository adapters backed by the selected ORM. Keep ORM records out of domain and application interfaces.

## Preserve the model

Maintain these core tables/models:

```text
users(id, telegram_id, language, created_at, last_seen_at)
tracks(id, title, normalized_title, duration_ms, isrc, album_id, created_at)
artists
track_artists
albums
track_sources(id, track_id, provider, provider_track_id, canonical_url, metadata_json, created_at)
search_events(id, user_id, track_id?, input_type, input_provider?, input_hash, status, latency_ms, created_at)
user_track_history(user_id, track_id, first_requested_at, last_requested_at, request_count)
track_stats
audio_sources
```

- Use an application-owned ID as the `users` primary key; never use Telegram ID as the internal PK.
- Store canonicalized URLs only when required. Otherwise store a stable input hash; remove tracking parameters before canonicalization.
- Store all timestamps as UTC instants and convert only at presentation boundaries.
- Keep raw search events append-oriented and separate from aggregates.

## Evolve safely

1. Change the ORM schema and add a migration in the same change.
2. Never edit an already released migration; add a forward migration.
3. Wrap related writes, such as track/source/history/event changes, in a transaction when partial success would violate behavior.
4. Add indexes for observed hot paths and foreign-key joins; verify query shapes rather than indexing every column.
5. Encode invariants as database constraints where possible.

Required uniqueness includes:

```text
users(telegram_id)
track_sources(provider, provider_track_id)
user_track_history(user_id, track_id)
```

Plan explicit backfills and compatibility steps for non-null or destructive schema changes. Test repository behavior against PostgreSQL, including constraint and transaction cases.
