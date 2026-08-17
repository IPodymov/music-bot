import type { ProviderTrackMetadata } from "../../../shared/types/provider.js";
import type { CanonicalTrack } from "./canonical-track.js";
import {
  normalizeIsrc,
  normalizeTrackText,
  trackVersionSignature,
} from "./track-normalization.js";

export type MatchDecision = {
  track: CanonicalTrack;
  confidence: number;
  matchMethod: "exact_isrc" | "provider_id" | "normalized_identity" | "fuzzy";
};

export class CanonicalMatcher {
  public match(
    metadata: ProviderTrackMetadata,
    candidates: readonly CanonicalTrack[],
  ): MatchDecision | null {
    const isrcMatch = this.findIsrcMatch(metadata, candidates);
    if (isrcMatch) {
      return { track: isrcMatch, confidence: 1, matchMethod: "exact_isrc" };
    }

    const sourceMatch = candidates.find((candidate) =>
      candidate.sources?.some(
        (source) =>
          source.provider === metadata.provider &&
          source.providerTrackId === metadata.providerTrackId,
      ),
    );
    if (sourceMatch) {
      return {
        track: sourceMatch,
        confidence: 0.99,
        matchMethod: "provider_id",
      };
    }

    const scored = candidates
      .map((track) => this.scoreIdentity(metadata, track))
      .filter((decision): decision is MatchDecision => decision !== null)
      .sort((left, right) => right.confidence - left.confidence);

    return scored[0] ?? null;
  }

  private findIsrcMatch(
    metadata: ProviderTrackMetadata,
    candidates: readonly CanonicalTrack[],
  ): CanonicalTrack | undefined {
    if (!metadata.isrc) {
      return undefined;
    }
    const inputIsrc = normalizeIsrc(metadata.isrc);
    return candidates.find(
      (candidate) =>
        candidate.isrc && normalizeIsrc(candidate.isrc) === inputIsrc,
    );
  }

  private scoreIdentity(
    metadata: ProviderTrackMetadata,
    track: CanonicalTrack,
  ): MatchDecision | null {
    if (
      trackVersionSignature(metadata.title) !==
      trackVersionSignature(track.title)
    ) {
      return null;
    }

    const inputTitle = normalizeTrackText(metadata.title);
    const candidateTitle = normalizeTrackText(track.title);
    const inputArtists = metadata.artists.map(normalizeTrackText);
    const candidateArtists = track.artists.map((artist) =>
      normalizeTrackText(artist.name),
    );
    const artistsMatch = inputArtists.some((artist) =>
      candidateArtists.includes(artist),
    );
    if (!artistsMatch) {
      return null;
    }

    const durationDifference =
      metadata.durationMs !== undefined && track.durationMs !== undefined
        ? Math.abs(metadata.durationMs - track.durationMs)
        : undefined;
    if (durationDifference !== undefined && durationDifference > 10_000) {
      return null;
    }

    if (inputTitle === candidateTitle) {
      const confidence =
        durationDifference === undefined
          ? 0.86
          : durationDifference <= 4_000
            ? 0.94
            : 0.82;
      return { track, confidence, matchMethod: "normalized_identity" };
    }

    const titleSimilarity = tokenJaccard(inputTitle, candidateTitle);
    if (titleSimilarity < 0.72) {
      return null;
    }

    const confidence = Math.min(0.79, 0.55 + titleSimilarity * 0.25);
    return { track, confidence, matchMethod: "fuzzy" };
  }
}

function tokenJaccard(left: string, right: string): number {
  const leftTokens = new Set(left.split(" ").filter(Boolean));
  const rightTokens = new Set(right.split(" ").filter(Boolean));
  const intersection = [...leftTokens].filter((token) =>
    rightTokens.has(token),
  ).length;
  const union = new Set([...leftTokens, ...rightTokens]).size;
  return union === 0 ? 0 : intersection / union;
}
