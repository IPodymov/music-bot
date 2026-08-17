import { NotConfiguredProvider } from "../not-configured-provider.js";

export class TidalProvider extends NotConfiguredProvider {
  public readonly name = "tidal" as const;
}
