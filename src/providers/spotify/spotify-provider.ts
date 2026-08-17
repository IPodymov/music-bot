import { z } from "zod";
import type {
  MusicMetadataProvider,
  TrackSearchProvider
} from "../../modules/tracks/application/provider-contracts.js";
import {
  InvalidInputError,
  ProviderError,
  ProviderNotConfiguredError
} from "../../shared/errors/app-errors.js";
import {
  ProviderTrackMetadataSchema,
  type ProviderTrackMetadata
} from "../../shared/types/provider.js";
import { parseSupportedUrl } from "../../shared/validation/supported-url.js";
import type { CacheStore } from "../../infrastructure/redis/cache-store.js";
import type { MetricsRegistry } from "../../infrastructure/observability/metrics.js";

const spotifyArtistSchema = z.object({ name: z.string().min(1) });
const spotifyTrackSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  artists: z.array(spotifyArtistSchema).min(1),
  album: z.object({ name: z.string().min(1) }),
  duration_ms: z.number().int().positive(),
  external_ids: z.object({ isrc: z.string().min(1).optional() }).optional(),
  external_urls: z.object({ spotify: z.string().url() })
});
const spotifySearchSchema = z.object({
  tracks: z.object({ items: z.array(spotifyTrackSchema) })
});
const spotifyTokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive()
});

type SpotifyProviderOptions = {
  clientId?: string;
  clientSecret?: string;
  requestTimeoutMs: number;
  metadataCacheTtlSeconds: number;
};

export class SpotifyProvider implements MusicMetadataProvider, TrackSearchProvider {
  public readonly name = "spotify" as const;

  public constructor(
    private readonly options: SpotifyProviderOptions,
    private readonly cache: CacheStore,
    private readonly metrics: MetricsRegistry
  ) {}

  public canHandle(input: string): boolean {
    return extractSpotifyTrackId(input) !== null;
  }

  public async resolve(input: string): Promise<ProviderTrackMetadata> {
    const trackId = extractSpotifyTrackId(input);
    if (!trackId) {
      throw new InvalidInputError("Invalid Spotify track URL");
    }

    const cacheKey = `track:provider:spotify:${trackId}`;
    const cached = await this.cache.get(cacheKey);
    if (cached) {
      try {
        const parsed = ProviderTrackMetadataSchema.safeParse(JSON.parse(cached) as unknown);
        if (parsed.success) {
          return parsed.data;
        }
      } catch {
        // Ignore corrupt cache data and refresh it from the official API.
      }
    }

    const accessToken = await this.getAccessToken();
    const track = await this.requestJson(
      `https://api.spotify.com/v1/tracks/${encodeURIComponent(trackId)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
      spotifyTrackSchema
    );
    const metadata = mapSpotifyTrack(track);
    await this.cache.set(cacheKey, JSON.stringify(metadata), this.options.metadataCacheTtlSeconds);
    return metadata;
  }

  public async search(query: string): Promise<ProviderTrackMetadata[]> {
    if (query.trim().length === 0) {
      throw new InvalidInputError("Search query is empty");
    }
    const accessToken = await this.getAccessToken();
    const searchUrl = new URL("https://api.spotify.com/v1/search");
    searchUrl.searchParams.set("q", query);
    searchUrl.searchParams.set("type", "track");
    searchUrl.searchParams.set("limit", "5");
    const result = await this.requestJson(
      searchUrl.toString(),
      { headers: { Authorization: `Bearer ${accessToken}` } },
      spotifySearchSchema
    );
    return result.tracks.items.map(mapSpotifyTrack);
  }

  private async getAccessToken(): Promise<string> {
    if (!this.options.clientId || !this.options.clientSecret) {
      throw new ProviderNotConfiguredError(this.name);
    }

    const cacheKey = "provider:spotify:access-token";
    const cached = await this.cache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const credentials = Buffer.from(
      `${this.options.clientId}:${this.options.clientSecret}`,
      "utf8"
    ).toString("base64");
    const token = await this.requestJson(
      "https://accounts.spotify.com/api/token",
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${credentials}`,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({ grant_type: "client_credentials" })
      },
      spotifyTokenSchema
    );
    await this.cache.set(cacheKey, token.access_token, Math.max(60, token.expires_in - 60));
    return token.access_token;
  }

  private async requestJson<T>(
    url: string,
    init: RequestInit,
    schema: z.ZodType<T>
  ): Promise<T> {
    const maxAttempts = 2;
    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const startedAt = performance.now();
      let errorRecorded = false;
      this.metrics.increment("provider_requests_total", { provider: this.name });
      try {
        const response = await fetch(url, {
          ...init,
          signal: AbortSignal.timeout(this.options.requestTimeoutMs)
        });
        if (response.ok) {
          const payload: unknown = await response.json();
          const parsed = schema.safeParse(payload);
          if (!parsed.success) {
            errorRecorded = true;
            this.metrics.increment("provider_errors_total", {
              provider: this.name,
              code: "PROVIDER_INVALID_RESPONSE"
            });
            throw new ProviderError(
              this.name,
              "PROVIDER_INVALID_RESPONSE",
              false,
              "Spotify response schema validation failed"
            );
          }
          return parsed.data;
        }

        const retryable = response.status === 429 || response.status >= 500;
        errorRecorded = true;
        this.metrics.increment("provider_errors_total", {
          provider: this.name,
          code: `PROVIDER_HTTP_${response.status}`
        });
        if (!retryable || attempt === maxAttempts) {
          throw new ProviderError(
            this.name,
            `PROVIDER_HTTP_${response.status}`,
            retryable,
            `Spotify returned HTTP ${response.status}`
          );
        }
        await wait(backoffMs(response.headers.get("retry-after"), attempt));
      } catch (error) {
        if (!errorRecorded) {
          this.metrics.increment("provider_errors_total", {
            provider: this.name,
            code: error instanceof ProviderError ? error.code : "PROVIDER_NETWORK_ERROR"
          });
        }
        if (error instanceof ProviderError) {
          if (!error.retryable || attempt === maxAttempts) {
            throw error;
          }
          lastError = error;
          continue;
        }
        lastError = error;
        if (attempt === maxAttempts) {
          throw new ProviderError(
            this.name,
            "PROVIDER_NETWORK_ERROR",
            true,
            "Spotify request failed",
            { cause: error }
          );
        }
        await wait(100 * 2 ** (attempt - 1));
      } finally {
        this.metrics.observe("provider_latency_ms", performance.now() - startedAt, {
          provider: this.name
        });
      }
    }
    throw new ProviderError(this.name, "PROVIDER_NETWORK_ERROR", true, "Spotify request failed", {
      cause: lastError
    });
  }
}

function extractSpotifyTrackId(input: string): string | null {
  const supported = parseSupportedUrl(input);
  if (!supported || supported.provider !== "spotify" || supported.url.hostname !== "open.spotify.com") {
    return null;
  }
  const segments = supported.url.pathname.split("/").filter(Boolean);
  if (segments[0] !== "track" || !segments[1] || !/^[a-z\d]{22}$/iu.test(segments[1])) {
    return null;
  }
  return segments[1];
}

function mapSpotifyTrack(track: z.infer<typeof spotifyTrackSchema>): ProviderTrackMetadata {
  return ProviderTrackMetadataSchema.parse({
    provider: "spotify",
    providerTrackId: track.id,
    canonicalUrl: track.external_urls.spotify,
    title: track.name,
    artists: track.artists.map((artist) => artist.name),
    album: track.album.name,
    durationMs: track.duration_ms,
    isrc: track.external_ids?.isrc
  });
}

function backoffMs(retryAfter: string | null, attempt: number): number {
  const seconds = retryAfter ? Number(retryAfter) : Number.NaN;
  if (Number.isFinite(seconds)) {
    return Math.min(seconds * 1_000, 2_000);
  }
  return 100 * 2 ** (attempt - 1) + Math.floor(Math.random() * 50);
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
