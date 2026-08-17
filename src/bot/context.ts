import type { Context } from "grammy";
import type { ProviderName } from "../shared/types/provider.js";

export type RequestState = {
  requestId: string;
  startedAt: number;
  internalUserId?: string;
  provider?: ProviderName;
  trackId?: string;
  status?: string;
};

export type BotContext = Context & {
  requestState: RequestState;
};
