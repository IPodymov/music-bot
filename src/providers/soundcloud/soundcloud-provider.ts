import { NotConfiguredProvider } from "../not-configured-provider.js";

export class SoundCloudProvider extends NotConfiguredProvider {
  public readonly name = "soundcloud" as const;
}
