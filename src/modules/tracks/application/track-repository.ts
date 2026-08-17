import type { ProviderTrackMetadata } from "../../../shared/types/provider.js";
import type { CanonicalTrack } from "../domain/canonical-track.js";

export interface TrackRepository {
  findByIsrc(isrc: string): Promise<CanonicalTrack | null>;
  findBySource(
    provider: string,
    providerTrackId: string,
  ): Promise<CanonicalTrack | null>;
  findCandidates(
    normalizedTitle: string,
    limit: number,
  ): Promise<CanonicalTrack[]>;
  create(metadata: ProviderTrackMetadata): Promise<CanonicalTrack>;
  attachSource(trackId: string, metadata: ProviderTrackMetadata): Promise<void>;
}

export interface AudioAvailabilityResolver {
  isAvailable(trackId: string): Promise<boolean>;
}
