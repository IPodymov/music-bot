import { randomUUID } from "node:crypto";
import type { MiddlewareFn } from "grammy";
import type { Logger } from "pino";
import type { MetricsRegistry } from "../../infrastructure/observability/metrics.js";
import type { BotContext } from "../context.js";

export function requestContextMiddleware(
  logger: Logger,
  metrics: MetricsRegistry,
): MiddlewareFn<BotContext> {
  return async (context, next) => {
    context.requestState = {
      requestId: randomUUID(),
      startedAt: performance.now(),
    };
    try {
      await next();
    } finally {
      metrics.increment("bot_updates_total", {
        status: context.requestState.status ?? "ignored",
      });
      logger.info(
        {
          event: "bot_update_processed",
          requestId: context.requestState.requestId,
          telegramUpdateId: context.update.update_id,
          internalUserId: context.requestState.internalUserId,
          provider: context.requestState.provider,
          trackId: context.requestState.trackId,
          latencyMs: Math.round(
            performance.now() - context.requestState.startedAt,
          ),
          status: context.requestState.status ?? "ignored",
        },
        "Telegram update processed",
      );
    }
  };
}
