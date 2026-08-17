import type { Bot } from "grammy";
import type { Logger } from "pino";
import type { TrackRequestService } from "../app/track-request-service.js";
import type { GetHistoryService } from "../modules/history/application/get-history-service.js";
import type { TelegramUpdateIdempotencyStore } from "../infrastructure/redis/idempotency-store.js";
import type { RateLimiter } from "../infrastructure/redis/rate-limiter.js";
import type { MetricsRegistry } from "../infrastructure/observability/metrics.js";
import type { BotContext } from "./context.js";
import { registerCommandHandlers } from "./handlers/command-handlers.js";
import { registerTrackRequestHandler } from "./handlers/track-request-handler.js";
import { handleBotError } from "./middleware/error-handler.js";
import { idempotencyMiddleware } from "./middleware/idempotency.js";
import { rateLimitMiddleware } from "./middleware/rate-limit.js";
import { requestContextMiddleware } from "./middleware/request-context.js";

export type BotDependencies = {
  logger: Logger;
  metrics: MetricsRegistry;
  idempotency: TelegramUpdateIdempotencyStore;
  rateLimiter: RateLimiter;
  trackRequests: TrackRequestService;
  getHistory: GetHistoryService;
};

export function configureBot(
  bot: Bot<BotContext>,
  dependencies: BotDependencies,
): void {
  bot.use(requestContextMiddleware(dependencies.logger, dependencies.metrics));
  bot.use(idempotencyMiddleware(dependencies.idempotency, dependencies.logger));
  bot.use(rateLimitMiddleware(dependencies.rateLimiter));
  registerCommandHandlers(bot, dependencies.getHistory);
  registerTrackRequestHandler(bot, dependencies.trackRequests);
  bot.catch((error) => handleBotError(error, dependencies.logger));
}
