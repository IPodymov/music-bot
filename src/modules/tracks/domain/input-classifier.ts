import type { ProviderName } from "../../../shared/types/provider.js";
import {
  looksLikeUrl,
  parseSupportedUrl,
} from "../../../shared/validation/supported-url.js";

export type InputType =
  | "spotify_url"
  | "apple_music_url"
  | "deezer_url"
  | "tidal_url"
  | "youtube_music_url"
  | "soundcloud_url"
  | "text_query"
  | "unknown";

export type ClassifiedInput = {
  type: InputType;
  provider?: ProviderName;
  normalizedInput: string;
};

const providerInputTypes: Record<ProviderName, InputType> = {
  spotify: "spotify_url",
  apple_music: "apple_music_url",
  deezer: "deezer_url",
  tidal: "tidal_url",
  youtube_music: "youtube_music_url",
  soundcloud: "soundcloud_url",
};

export class InputClassifier {
  public constructor(private readonly maxLength: number) {}

  public classify(rawInput: string): ClassifiedInput {
    const input = rawInput.trim();
    if (input.length === 0 || input.length > this.maxLength) {
      return { type: "unknown", normalizedInput: "" };
    }

    const supportedUrl = parseSupportedUrl(input);
    if (supportedUrl) {
      return {
        type: providerInputTypes[supportedUrl.provider],
        provider: supportedUrl.provider,
        normalizedInput: supportedUrl.canonicalInput,
      };
    }

    if (looksLikeUrl(input)) {
      return { type: "unknown", normalizedInput: "" };
    }

    return { type: "text_query", normalizedInput: input.replace(/\s+/gu, " ") };
  }
}
