import type { Redis } from "ioredis";
import { describe, expect, it, vi } from "vitest";
import { TelegramUpdateIdempotencyStore } from "../src/infrastructure/redis/idempotency-store.js";

describe("TelegramUpdateIdempotencyStore", () => {
  it("claims an update once with a bounded TTL", async () => {
    const set = vi.fn().mockResolvedValueOnce("OK").mockResolvedValueOnce(null);
    const redis = { set } as unknown as Redis;
    const store = new TelegramUpdateIdempotencyStore(redis, 3_600);

    await expect(store.claim(42)).resolves.toBe(true);
    await expect(store.claim(42)).resolves.toBe(false);
    expect(set).toHaveBeenCalledWith("telegram:update:42", "processing", "EX", 3_600, "NX");
  });
});
