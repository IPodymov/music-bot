import type { ProviderName } from "../types/provider.js";

export type SupportedUrl = {
  provider: ProviderName;
  url: URL;
  canonicalInput: string;
};

const hostProviders = new Map<string, ProviderName>([
  ["open.spotify.com", "spotify"],
  ["spotify.link", "spotify"],
  ["spoti.fi", "spotify"],
  ["music.apple.com", "apple_music"],
  ["itunes.apple.com", "apple_music"],
  ["www.deezer.com", "deezer"],
  ["deezer.com", "deezer"],
  ["www.tidal.com", "tidal"],
  ["tidal.com", "tidal"],
  ["listen.tidal.com", "tidal"],
  ["music.youtube.com", "youtube_music"],
  ["soundcloud.com", "soundcloud"],
  ["www.soundcloud.com", "soundcloud"],
]);

const functionalQueryParameters: Readonly<
  Record<ProviderName, ReadonlySet<string>>
> = {
  spotify: new Set(),
  apple_music: new Set(["i"]),
  deezer: new Set(),
  tidal: new Set(),
  youtube_music: new Set(["v"]),
  soundcloud: new Set(),
};

export function parseSupportedUrl(input: string): SupportedUrl | null {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return null;
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  const provider = hostProviders.get(hostname);
  if (!provider) {
    return null;
  }

  url.hostname = hostname;
  url.hash = "";
  const allowedParameters = functionalQueryParameters[provider];
  for (const key of [...url.searchParams.keys()]) {
    if (!allowedParameters.has(key)) {
      url.searchParams.delete(key);
    }
  }

  return { provider, url, canonicalInput: url.toString() };
}

export function looksLikeUrl(input: string): boolean {
  return /^[a-z][a-z\d+.-]*:\/\//iu.test(input) || /^www\./iu.test(input);
}
