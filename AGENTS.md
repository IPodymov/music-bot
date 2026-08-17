# Project Instructions

Build this Telegram music resolver as a TypeScript modular monolith. Streaming-service URLs identify tracks and provide metadata; they are not authorization to obtain or distribute protected audio.

## Skill routing

Load the relevant project skills from `.codex/skills/` before changing code:

- `architecture`: place every feature in a module and preserve dependency boundaries.
- `telegram-bot`: change grammY handlers, middleware, commands, update processing, or Telegram delivery.
- `track-resolution`: classify inputs, resolve metadata, match tracks, or evolve `CanonicalTrack`.
- `database`: change PostgreSQL/ORM models, repositories, indexes, transactions, or migrations.
- `providers`: add or change an external music metadata adapter.
- `analytics`: emit usage events, build aggregates, or calculate product metrics.
- `testing`: add or revise meaningful automated coverage.
- `security-and-compliance`: handle external URLs, credentials, abuse controls, audio acquisition, or delivery. Treat this skill as mandatory for those changes.
- `observability`: add runtime paths, queues, external calls, logs, metrics, or operational errors.

Combine skills for cross-cutting work. Keep domain-specific detail in the owning skill rather than duplicating it here.

## Coding baseline

- Write strict TypeScript; avoid `any` when a precise type or `unknown` plus narrowing works.
- Validate data at every external boundary with schemas.
- Keep functions small, dependencies explicit, errors handled, and promises awaited or deliberately observed.
- Keep configuration in one typed config layer; use no global mutable state.
- Keep transport DTOs, provider payloads, persistence records, and domain models distinct.
- Use domain names instead of generic dumping grounds; do not grow catch-all `utils.ts` files.
- Add a migration with each schema change and tests with substantial business logic.
- Before adding a dependency, verify the existing stack cannot solve the problem clearly.

Use these terms consistently: `CanonicalTrack`, `ProviderTrackMetadata`, `TrackSource`, `AudioSource`, `TrackResolver`, `CanonicalMatcher`, `SearchEvent`, `UserTrackHistory`, and `TrackStats`. Use `Track` as the primary entity term; do not alternate with `song`, `musicItem`, `media`, `record`, or `trackObject` for the same concept.
