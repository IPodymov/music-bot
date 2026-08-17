import { describe, expect, it } from "vitest";
import type { ProviderTrackMetadata } from "../src/shared/types/provider.js";
import { CanonicalMatcher } from "../src/modules/tracks/domain/canonical-matcher.js";
import type { CanonicalTrack } from "../src/modules/tracks/domain/canonical-track.js";

const matcher = new CanonicalMatcher();

function metadata(overrides: Partial<ProviderTrackMetadata> = {}): ProviderTrackMetadata {
  return {
    provider: "spotify",
    providerTrackId: "provider-track-1",
    title: "Blinding Lights",
    artists: ["The Weeknd"],
    durationMs: 200_000,
    ...overrides
  };
}

function track(overrides: Partial<CanonicalTrack> = {}): CanonicalTrack {
  return {
    id: "track-1",
    title: "Blinding Lights",
    normalizedTitle: "blinding lights",
    artists: [{ id: "artist-1", name: "The Weeknd" }],
    durationMs: 201_000,
    ...overrides
  };
}

describe("CanonicalMatcher", () => {
  it("uses exact ISRC as the strongest match", () => {
    const result = matcher.match(metadata({ provider: "deezer", isrc: "US-ABC-12-34567" }), [
      track({ isrc: "USABC1234567" })
    ]);
    expect(result).toMatchObject({ confidence: 1, matchMethod: "exact_isrc" });
  });

  it("matches an already known provider ID", () => {
    const result = matcher.match(metadata(), [
      track({ sources: [{ provider: "spotify", providerTrackId: "provider-track-1" }] })
    ]);
    expect(result).toMatchObject({ confidence: 0.99, matchMethod: "provider_id" });
  });

  it("matches normalized title, artist, and compatible duration", () => {
    const result = matcher.match(metadata(), [track()]);
    expect(result?.matchMethod).toBe("normalized_identity");
    expect(result?.confidence).toBeGreaterThan(0.9);
  });

  it("matches without ISRC when identity evidence is strong", () => {
    const result = matcher.match(metadata(), [track()]);
    expect(result?.matchMethod).toBe("normalized_identity");
  });

  it("rejects a material duration mismatch", () => {
    expect(matcher.match(metadata({ durationMs: 160_000 }), [track({ durationMs: 220_000 })])).toBeNull();
  });

  it("does not match the same title by a different artist", () => {
    expect(matcher.match(metadata(), [track({ artists: [{ id: "other", name: "Other Artist" }] })])).toBeNull();
  });

  it("does not merge original and live versions", () => {
    expect(matcher.match(metadata(), [track({ title: "Blinding Lights (Live)" })])).toBeNull();
  });

  it("does not merge original and remastered versions", () => {
    expect(matcher.match(metadata(), [track({ title: "Blinding Lights - Remastered 2025" })])).toBeNull();
  });
});
