import { describe, expect, it } from "vitest";
import {
  RateLimiter,
  type RateLimitStore
} from "../src/infrastructure/redis/rate-limiter.js";
import { RateLimitError } from "../src/shared/errors/app-errors.js";

class WindowStore implements RateLimitStore {
  private readonly values = new Map<string, { count: number; expiresAt: number }>();
  public now = 0;

  public increment(key: string, windowSeconds: number): Promise<number> {
    const existing = this.values.get(key);
    if (!existing || existing.expiresAt <= this.now) {
      this.values.set(key, { count: 1, expiresAt: this.now + windowSeconds * 1_000 });
      return Promise.resolve(1);
    }
    existing.count += 1;
    return Promise.resolve(existing.count);
  }
}

describe("RateLimiter", () => {
  it("allows requests within the configured limit", async () => {
    const limiter = new RateLimiter(new WindowStore(), 2, 30);
    await expect(limiter.check("user-1")).resolves.toBeUndefined();
    await expect(limiter.check("user-1")).resolves.toBeUndefined();
  });

  it("rejects requests over the configured limit", async () => {
    const limiter = new RateLimiter(new WindowStore(), 1, 30);
    await limiter.check("user-1");
    await expect(limiter.check("user-1")).rejects.toBeInstanceOf(RateLimitError);
  });

  it("resets after the TTL window", async () => {
    const store = new WindowStore();
    const limiter = new RateLimiter(store, 1, 30);
    await limiter.check("user-1");
    store.now = 30_001;
    await expect(limiter.check("user-1")).resolves.toBeUndefined();
  });
});
