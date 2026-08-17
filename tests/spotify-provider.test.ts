import { afterEach, describe, expect, it, vi } from "vitest";
import type { CacheStore } from "../src/infrastructure/redis/cache-store.js";
import { SpotifyProvider } from "../src/providers/spotify/spotify-provider.js";
import { ProviderError, ProviderNotConfiguredError } from "../src/shared/errors/app-errors.js";
import { MetricsRegistry } from "../src/infrastructure/observability/metrics.js";

const emptyCache: CacheStore = {
  get: async () => null,
  set: async () => undefined
};

describe("SpotifyProvider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("recognizes official Spotify track URLs", () => {
    const provider = createProvider();
    expect(provider.canHandle("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")).toBe(true);
    expect(provider.canHandle("https://open.spotify.com/album/4yP0hdKOZPNshxUOjY0cZj")).toBe(false);
  });

  it("returns a typed configuration error without credentials", async () => {
    await expect(
      createProvider().resolve("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
    ).rejects.toBeInstanceOf(ProviderNotConfiguredError);
  });

  it("maps validated official API responses to provider-neutral metadata", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ access_token: "access-token", expires_in: 3_600 }))
      .mockResolvedValueOnce(
        jsonResponse({
          id: "4uLU6hMCjMI75M1A2tKUQC",
          name: "Never Gonna Give You Up",
          artists: [{ name: "Rick Astley" }],
          album: { name: "Whenever You Need Somebody" },
          duration_ms: 213_573,
          external_ids: { isrc: "GBARL9300135" },
          external_urls: {
            spotify: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
          }
        })
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await createConfiguredProvider().resolve(
      "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
    );

    expect(result).toEqual({
      provider: "spotify",
      providerTrackId: "4uLU6hMCjMI75M1A2tKUQC",
      canonicalUrl: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
      title: "Never Gonna Give You Up",
      artists: ["Rick Astley"],
      album: "Whenever You Need Somebody",
      durationMs: 213_573,
      isrc: "GBARL9300135"
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects an invalid provider response with a typed error", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(jsonResponse({ access_token: "access-token", expires_in: 3_600 }))
        .mockResolvedValueOnce(jsonResponse({ id: "missing-required-fields" }))
    );

    const error = await createConfiguredProvider()
      .resolve("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ code: "PROVIDER_INVALID_RESPONSE", retryable: false });
  });
});

function createProvider(): SpotifyProvider {
  return new SpotifyProvider(
    { requestTimeoutMs: 1_000, metadataCacheTtlSeconds: 60 },
    emptyCache,
    new MetricsRegistry()
  );
}

function createConfiguredProvider(): SpotifyProvider {
  return new SpotifyProvider(
    {
      clientId: "client-id",
      clientSecret: "client-secret",
      requestTimeoutMs: 1_000,
      metadataCacheTtlSeconds: 60
    },
    emptyCache,
    new MetricsRegistry()
  );
}

function jsonResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}
