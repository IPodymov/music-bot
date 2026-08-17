import type { Redis } from "ioredis";

export class TelegramUpdateIdempotencyStore {
  public constructor(
    private readonly redis: Redis,
    private readonly ttlSeconds: number,
  ) {}

  public async claim(updateId: number): Promise<boolean> {
    const result = await this.redis.set(
      `telegram:update:${updateId}`,
      "processing",
      "EX",
      this.ttlSeconds,
      "NX",
    );
    return result === "OK";
  }
}
