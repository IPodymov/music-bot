import {
  InvalidInputError,
  TrackNotFoundError,
} from "../../../shared/errors/app-errors.js";
import type { ProviderTrackMetadata } from "../../../shared/types/provider.js";
import type { ClassifiedInput } from "../domain/input-classifier.js";
import { CanonicalMatcher } from "../domain/canonical-matcher.js";
import { normalizeTrackText } from "../domain/track-normalization.js";
import type { CanonicalTrack } from "../domain/canonical-track.js";
import type { ProviderRegistry } from "./provider-registry.js";
import type {
  AudioAvailabilityResolver,
  TrackRepository,
} from "./track-repository.js";

export type TrackResolutionResult = {
  track: CanonicalTrack;
  sourceMetadata: ProviderTrackMetadata;
  matchConfidence: number;
  matchMethod: string;
  audioAvailable: boolean;
};

export class TrackResolver {
  public constructor(
    private readonly providers: ProviderRegistry,
    private readonly tracks: TrackRepository,
    private readonly matcher: CanonicalMatcher,
    private readonly audioAvailability: AudioAvailabilityResolver,
  ) {}

  public async resolve(input: ClassifiedInput): Promise<TrackResolutionResult> {
    const { metadata, discoveryConfidence, discoveryMethod } =
      input.type === "text_query"
        ? await this.resolveTextQuery(input.normalizedInput)
        : await this.resolveProviderUrl(input);

    const canonical = await this.resolveCanonical(metadata);
    const audioAvailable = await this.audioAvailability.isAvailable(
      canonical.track.id,
    );
    return {
      track: canonical.track,
      sourceMetadata: metadata,
      matchConfidence: Math.min(discoveryConfidence, canonical.confidence),
      matchMethod: `${discoveryMethod}:${canonical.method}`,
      audioAvailable,
    };
  }

  private async resolveProviderUrl(input: ClassifiedInput) {
    if (!input.provider || input.type === "unknown") {
      throw new InvalidInputError();
    }
    const provider = this.providers.get(input.provider, input.normalizedInput);
    return {
      metadata: await provider.resolve(input.normalizedInput),
      discoveryConfidence: 1,
      discoveryMethod: "provider_url",
    };
  }

  private async resolveTextQuery(query: string) {
    const results = await this.providers.getSearchProvider().search(query);
    const best = selectBestSearchResult(query, results);
    if (!best || best.confidence < 0.6) {
      throw new TrackNotFoundError(
        "Provider search returned no confident result",
      );
    }
    return {
      metadata: best.metadata,
      discoveryConfidence: best.confidence,
      discoveryMethod: "provider_search",
    };
  }

  private async resolveCanonical(metadata: ProviderTrackMetadata) {
    if (metadata.isrc) {
      const byIsrc = await this.tracks.findByIsrc(metadata.isrc);
      if (byIsrc) {
        await this.tracks.attachSource(byIsrc.id, metadata);
        return { track: byIsrc, confidence: 1, method: "exact_isrc" };
      }
    }

    const bySource = await this.tracks.findBySource(
      metadata.provider,
      metadata.providerTrackId,
    );
    if (bySource) {
      return { track: bySource, confidence: 0.99, method: "provider_id" };
    }

    const candidates = await this.tracks.findCandidates(
      normalizeTrackText(metadata.title),
      20,
    );
    const decision = this.matcher.match(metadata, candidates);
    if (decision) {
      await this.tracks.attachSource(decision.track.id, metadata);
      return {
        track: decision.track,
        confidence: decision.confidence,
        method: decision.matchMethod,
      };
    }

    return {
      track: await this.tracks.create(metadata),
      confidence: 1,
      method: "created",
    };
  }
}

function selectBestSearchResult(
  query: string,
  results: readonly ProviderTrackMetadata[],
): { metadata: ProviderTrackMetadata; confidence: number } | null {
  const [artistQuery, titleQuery] = query
    .split(/\s+[-–—]\s+/u, 2)
    .map(normalizeTrackText);
  if (!artistQuery || !titleQuery) {
    const first = results[0];
    return first ? { metadata: first, confidence: 0.65 } : null;
  }

  const scored = results
    .map((metadata) => {
      const title = normalizeTrackText(metadata.title);
      const artists = metadata.artists.map(normalizeTrackText);
      const titleScore =
        title === titleQuery ? 0.6 : tokenOverlap(titleQuery, title) * 0.45;
      const artistScore = artists.includes(artistQuery)
        ? 0.4
        : Math.max(
            ...artists.map((artist) => tokenOverlap(artistQuery, artist) * 0.3),
          );
      return { metadata, confidence: Math.min(1, titleScore + artistScore) };
    })
    .sort((left, right) => right.confidence - left.confidence);
  return scored[0] ?? null;
}

function tokenOverlap(left: string, right: string): number {
  const leftTokens = new Set(left.split(" ").filter(Boolean));
  const rightTokens = new Set(right.split(" ").filter(Boolean));
  const matches = [...leftTokens].filter((token) =>
    rightTokens.has(token),
  ).length;
  return leftTokens.size === 0 ? 0 : matches / leftTokens.size;
}
