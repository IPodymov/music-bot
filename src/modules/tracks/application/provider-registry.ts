import {
  InvalidInputError,
  ProviderNotConfiguredError,
} from "../../../shared/errors/app-errors.js";
import type { ProviderName } from "../../../shared/types/provider.js";
import type {
  MusicMetadataProvider,
  TrackSearchProvider,
} from "./provider-contracts.js";

export class ProviderRegistry {
  private readonly providers: ReadonlyMap<ProviderName, MusicMetadataProvider>;

  public constructor(
    providers: readonly MusicMetadataProvider[],
    private readonly searchProvider?: TrackSearchProvider,
  ) {
    this.providers = new Map(
      providers.map((provider) => [provider.name, provider]),
    );
  }

  public get(providerName: ProviderName, input: string): MusicMetadataProvider {
    const provider = this.providers.get(providerName);
    if (!provider) {
      throw new ProviderNotConfiguredError(providerName);
    }
    if (!provider.canHandle(input)) {
      throw new InvalidInputError(
        `Input is not a valid ${providerName} track URL`,
      );
    }
    return provider;
  }

  public getSearchProvider(): TrackSearchProvider {
    if (!this.searchProvider) {
      throw new ProviderNotConfiguredError("track_search");
    }
    return this.searchProvider;
  }
}
