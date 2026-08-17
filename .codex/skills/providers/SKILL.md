---
name: providers
description: Integrate music catalog and metadata providers behind provider-neutral contracts. Use when adding or changing Spotify, Apple Music, Deezer, Tidal, YouTube Music, or SoundCloud input handling, API clients, payload mapping, caching, timeouts, retries, or provider errors.
---

# Providers

Create one isolated adapter per provider under `providers/{spotify,apple-music,deezer,tidal,youtube-music,soundcloud}` as needed.

## Keep the boundary neutral

Implement the application-facing shape:

```ts
interface MusicMetadataProvider {
  canHandle(input: string): boolean;
  resolve(input: string): Promise<ProviderTrackMetadata>;
}

type ProviderTrackMetadata = {
  provider: string;
  providerTrackId: string;
  canonicalUrl?: string;
  title: string;
  artists: string[];
  album?: string;
  durationMs?: number;
  isrc?: string;
};
```

- Keep SDK types, API payloads, authentication, URL quirks, and error bodies inside the adapter.
- Validate external responses before mapping them. Do not let provider-specific types reach application or domain code.
- Treat optional fields as truly optional; providers do not expose equal metadata.
- Use streaming services as authorized metadata/catalog sources unless their API and licensing explicitly permit more.

## Make calls bounded

- Set connection and total timeouts.
- Retry only safe transient failures, honor `Retry-After`, use bounded exponential backoff with jitter, and cap attempts.
- Apply per-provider rate limits and concurrency limits.
- Cache stable successful metadata with an intentional TTL and namespaced/versioned keys; avoid caching secrets or unbounded error responses.
- Map failures to structured errors containing provider, machine-readable code, retryability, and a safe cause.
- Never loop retries indefinitely or retry validation, authorization, and permanent not-found errors.

Add fixture-based contract tests for parsing, mapping, missing fields, rate limits, and representative errors. Load `security-and-compliance` for every provider that accepts URLs or can expose audio.
