import type { ProviderName, ProviderTrackMetadata } from "../../../shared/types/provider.js";

export interface MusicMetadataProvider {
  readonly name: ProviderName;
  canHandle(input: string): boolean;
  resolve(input: string): Promise<ProviderTrackMetadata>;
}

export interface TrackSearchProvider {
  search(query: string): Promise<ProviderTrackMetadata[]>;
}
