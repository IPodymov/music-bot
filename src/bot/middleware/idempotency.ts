import type { MiddlewareFn } from "grammy";
import type { Logger } from "pino";
import type { TelegramUpdateIdempotencyStore } from "../../infrastructure/redis/idempotency-store.js";
import type { BotContext } from "../context.js";

export function idempotencyMiddleware(
  store: TelegramUpdateIdempotencyStore,
  logger: Logger,
): MiddlewareFn<BotContext> {
  return async (context, next) => {
    const updateId = context.update.update_id;
    if (!(await store.claim(updateId))) {
      context.requestState.status = "duplicate";
      logger.warn(
        {
          event: "telegram_update_duplicate",
          requestId: context.requestState.requestId,
          telegramUpdateId: updateId,
          status: "duplicate",
        },
        "Duplicate Telegram update ignored",
      );
      return;
    }
    await next();
  };
}
