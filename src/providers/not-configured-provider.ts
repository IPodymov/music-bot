import type { MusicMetadataProvider } from "../modules/tracks/application/provider-contracts.js";
import {
  InvalidInputError,
  ProviderNotConfiguredError,
} from "../shared/errors/app-errors.js";
import type {
  ProviderName,
  ProviderTrackMetadata,
} from "../shared/types/provider.js";
import { parseSupportedUrl } from "../shared/validation/supported-url.js";

export abstract class NotConfiguredProvider implements MusicMetadataProvider {
  public abstract readonly name: ProviderName;

  public canHandle(input: string): boolean {
    return parseSupportedUrl(input)?.provider === this.name;
  }

  public resolve(input: string): Promise<ProviderTrackMetadata> {
    if (!this.canHandle(input)) {
      return Promise.reject(new InvalidInputError(`Invalid ${this.name} URL`));
    }
    return Promise.reject(new ProviderNotConfiguredError(this.name));
  }
}
