import { Redis } from "ioredis";
import type { Logger } from "pino";

export function createRedisClient(redisUrl: string, logger: Logger): Redis {
  const redis = new Redis(redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
  });

  redis.on("error", (error: Error) => {
    logger.error(
      { err: error, event: "redis_error" },
      "Redis connection error",
    );
  });

  return redis;
}

export async function connectRedis(
  redis: Redis,
  logger: Logger,
): Promise<void> {
  await redis.connect();
  await redis.ping();
  logger.info({ event: "redis_connected" }, "Redis connected");
}
