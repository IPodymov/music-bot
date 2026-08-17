import { describe, expect, it } from "vitest";
import { InputClassifier } from "../src/modules/tracks/domain/input-classifier.js";

const classifier = new InputClassifier(2_048);

describe("InputClassifier", () => {
  it.each([
    ["https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=secret", "spotify_url"],
    ["https://music.apple.com/us/album/example/123?i=456&utm_source=test", "apple_music_url"],
    ["https://www.deezer.com/track/3135556?utm_campaign=test", "deezer_url"],
    ["https://tidal.com/browse/track/123456", "tidal_url"],
    ["https://music.youtube.com/watch?v=dQw4w9WgXcQ&feature=share", "youtube_music_url"],
    ["https://soundcloud.com/artist/track-name?utm_source=test", "soundcloud_url"]
  ] as const)("classifies %s as %s", (input, expected) => {
    expect(classifier.classify(input).type).toBe(expected);
  });

  it("classifies plain text as a query", () => {
    expect(classifier.classify("The Weeknd - Blinding Lights")).toEqual({
      type: "text_query",
      normalizedInput: "The Weeknd - Blinding Lights"
    });
  });

  it("recognizes an allowlisted Spotify short URL without following it", () => {
    expect(classifier.classify("https://spoti.fi/abc123").type).toBe("spotify_url");
  });

  it("rejects an unsupported URL", () => {
    expect(classifier.classify("https://example.com/track/123").type).toBe("unknown");
  });

  it("rejects non-HTTPS and credential-bearing URLs", () => {
    expect(classifier.classify("http://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC").type).toBe(
      "unknown"
    );
    expect(
      classifier.classify("https://user:pass@open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC").type
    ).toBe("unknown");
  });

  it("removes tracking parameters but preserves functional parameters", () => {
    const apple = classifier.classify(
      "https://music.apple.com/us/album/example/123?i=456&utm_source=test"
    );
    expect(apple.normalizedInput).toBe("https://music.apple.com/us/album/example/123?i=456");
  });

  it("rejects input over the configured length", () => {
    expect(new InputClassifier(5).classify("123456").type).toBe("unknown");
  });
});
