import type { MiddlewareFn } from "grammy";
import type { RateLimiter } from "../../infrastructure/redis/rate-limiter.js";
import type { BotContext } from "../context.js";

export function rateLimitMiddleware(
  rateLimiter: RateLimiter,
): MiddlewareFn<BotContext> {
  return async (context, next) => {
    if (context.from) {
      await rateLimiter.check(context.from.id.toString());
    }
    await next();
  };
}
