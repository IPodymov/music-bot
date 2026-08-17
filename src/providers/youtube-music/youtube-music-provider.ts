import { NotConfiguredProvider } from "../not-configured-provider.js";

export class YouTubeMusicProvider extends NotConfiguredProvider {
  public readonly name = "youtube_music" as const;
}
