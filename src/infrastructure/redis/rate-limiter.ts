import type { Redis } from "ioredis";
import { RateLimitError } from "../../shared/errors/app-errors.js";

export interface RateLimitStore {
  increment(key: string, windowSeconds: number): Promise<number>;
}

export class RedisRateLimitStore implements RateLimitStore {
  public constructor(private readonly redis: Redis) {}

  public async increment(key: string, windowSeconds: number): Promise<number> {
    const result: unknown = await this.redis.eval(
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n",
      1,
      key,
      windowSeconds,
    );
    if (typeof result !== "number") {
      throw new Error("Redis rate limiter returned an invalid counter");
    }
    return result;
  }
}

export class RateLimiter {
  public constructor(
    private readonly store: RateLimitStore,
    private readonly maxRequests: number,
    private readonly windowSeconds: number,
  ) {}

  public async check(subject: string): Promise<void> {
    const count = await this.store.increment(
      `rate-limit:user:${subject}`,
      this.windowSeconds,
    );
    if (count > this.maxRequests) {
      throw new RateLimitError();
    }
  }
}
