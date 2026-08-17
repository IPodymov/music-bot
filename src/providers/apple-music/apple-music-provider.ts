import { NotConfiguredProvider } from "../not-configured-provider.js";

export class AppleMusicProvider extends NotConfiguredProvider {
  public readonly name = "apple_music" as const;
}
