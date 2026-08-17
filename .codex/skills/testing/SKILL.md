---
name: testing
description: Test the music resolver with Vitest at domain, application, repository, provider, URL, queue, and Telegram boundaries. Use when implementing business logic, fixing a regression, adding a provider, changing persistence, or defining a verification strategy.
---

# Testing

Use Vitest and test at the narrowest boundary that proves the behavior:

- Unit-test pure domain normalization and `CanonicalMatcher` rules.
- Application-test use cases with fakes at external ports.
- Integration-test repositories, constraints, migrations, and transactions against PostgreSQL.
- Contract-test each provider adapter with validated fixtures for success, partial metadata, and errors.
- Test Telegram update-to-command and result-to-reply mapping without calling the real Telegram API.

Place mocks/fakes only at external boundaries. Do not mock collaborators inside pure domain logic. Never call live provider APIs in unit tests.

## Required matching cases

Cover at least:

```text
same ISRC
same Track across providers
remaster vs original
live vs studio
same title, different artist
duration mismatch
missing ISRC
low-confidence fallback
```

Assert `confidence` and `matchMethod`, not only the selected track.

## Required URL cases

Cover Spotify, Apple Music, Deezer, Tidal, YouTube Music, and SoundCloud URLs plus invalid URLs, short URLs, unsupported hosts, and tracking parameters. Assert canonicalization and SSRF-safe rejection behavior.

## Change workflow

1. Reproduce a bug with a failing test when practical.
2. Add focused success, boundary, and failure cases for new logic.
3. Keep fixtures deterministic and sanitized; do not embed credentials or depend on wall-clock/network state.
4. Run targeted tests during iteration and the relevant full suite before handoff.
