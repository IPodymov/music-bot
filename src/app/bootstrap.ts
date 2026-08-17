import { Bot } from "grammy";
import pino, { type Logger } from "pino";
import { configureBot } from "../bot/bot.js";
import type { BotContext } from "../bot/context.js";
import { GrammyAudioGateway } from "../bot/infrastructure/grammy-audio-gateway.js";
import { startHealthServer, type HealthServer } from "../infrastructure/health/health-server.js";
import { createPrismaClient } from "../infrastructure/database/prisma.js";
import { createLogger } from "../infrastructure/logging/logger.js";
import { MetricsRegistry } from "../infrastructure/observability/metrics.js";
import {
  createQueueInfrastructure,
  type QueueInfrastructure
} from "../infrastructure/queue/analytics-queue.js";
import { RedisCacheStore } from "../infrastructure/redis/cache-store.js";
import { TelegramUpdateIdempotencyStore } from "../infrastructure/redis/idempotency-store.js";
import { RateLimiter, RedisRateLimitStore } from "../infrastructure/redis/rate-limiter.js";
import { connectRedis, createRedisClient } from "../infrastructure/redis/redis.js";
import { AnalyticsService } from "../modules/analytics/application/analytics-service.js";
import { PrismaAnalyticsRepository } from "../modules/analytics/infrastructure/prisma-analytics-repository.js";
import { GetHistoryService } from "../modules/history/application/get-history-service.js";
import { HistoryService } from "../modules/history/application/history-service.js";
import { PrismaUserTrackHistoryRepository } from "../modules/history/infrastructure/prisma-history-repository.js";
import {
  AudioDeliveryService,
  AuthorizedAudioProviderRegistry
} from "../modules/tracks/application/audio-delivery-service.js";
import { ProviderRegistry } from "../modules/tracks/application/provider-registry.js";
import { TrackResolver } from "../modules/tracks/application/track-resolver.js";
import { CanonicalMatcher } from "../modules/tracks/domain/canonical-matcher.js";
import { InputClassifier } from "../modules/tracks/domain/input-classifier.js";
import { PrismaAudioSourceRepository } from "../modules/tracks/infrastructure/prisma-audio-source-repository.js";
import { PrismaTrackRepository } from "../modules/tracks/infrastructure/prisma-track-repository.js";
import { PrismaUserRepository } from "../modules/users/infrastructure/prisma-user-repository.js";
import { AppleMusicProvider } from "../providers/apple-music/apple-music-provider.js";
import { DeezerProvider } from "../providers/deezer/deezer-provider.js";
import { SoundCloudProvider } from "../providers/soundcloud/soundcloud-provider.js";
import { SpotifyProvider } from "../providers/spotify/spotify-provider.js";
import { TidalProvider } from "../providers/tidal/tidal-provider.js";
import { YouTubeMusicProvider } from "../providers/youtube-music/youtube-music-provider.js";
import { PrismaClient } from "@prisma/client";
import type { Redis } from "ioredis";
import { TrackRequestService } from "./track-request-service.js";
import { hasPlaceholderTelegramToken, loadConfig } from "./config.js";

const fallbackLogger = pino({ base: { service: "telegram-music-resolver" } });

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config);
  const metrics = new MetricsRegistry();
  const prisma = createPrismaClient(logger);
  const redis = createRedisClient(config.REDIS_URL, logger);
  let healthServer: HealthServer | undefined;
  let queues: QueueInfrastructure | undefined;
  let bot: Bot<BotContext> | undefined;
  let pollingStarted = false;
  let shuttingDown = false;

  const shutdown = async (reason: string, exitCode = 0): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ event: "shutdown_started", reason }, "Graceful shutdown started");
    if (bot && pollingStarted) {
      await safely(() => bot?.stop(), logger, "telegram_stop_failed");
    }
    if (healthServer) {
      await safely(() => healthServer?.close(), logger, "health_server_stop_failed");
    }
    if (queues) {
      await safely(() => queues?.close(), logger, "queue_stop_failed");
    }
    await safely(() => closeRedis(redis), logger, "redis_stop_failed");
    await safely(() => prisma.$disconnect(), logger, "postgres_stop_failed");
    process.exitCode = exitCode;
    logger.info({ event: "shutdown_completed", reason, status: "stopped" }, "Shutdown completed");
  };

  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));

  try {
    await connectInfrastructure(prisma, redis, logger);

    const analyticsRepository = new PrismaAnalyticsRepository(prisma);
    queues = createQueueInfrastructure(config.REDIS_URL, analyticsRepository, logger, metrics);
    const analytics = new AnalyticsService(analyticsRepository, queues.queue);
    healthServer = await startHealthServer(config.PORT, prisma, redis, metrics, logger);

    const users = new PrismaUserRepository(prisma);
    const history = new HistoryService(new PrismaUserTrackHistoryRepository(prisma));
    const getHistory = new GetHistoryService(users, history);
    const cache = new RedisCacheStore(redis);
    const spotify = new SpotifyProvider(
      {
        ...(config.SPOTIFY_CLIENT_ID ? { clientId: config.SPOTIFY_CLIENT_ID } : {}),
        ...(config.SPOTIFY_CLIENT_SECRET ? { clientSecret: config.SPOTIFY_CLIENT_SECRET } : {}),
        requestTimeoutMs: config.PROVIDER_REQUEST_TIMEOUT_MS,
        metadataCacheTtlSeconds: config.PROVIDER_CACHE_TTL_SECONDS
      },
      cache,
      metrics
    );
    const providers = new ProviderRegistry(
      [
        spotify,
        new AppleMusicProvider(),
        new DeezerProvider(),
        new TidalProvider(),
        new YouTubeMusicProvider(),
        new SoundCloudProvider()
      ],
      spotify
    );

    bot = new Bot<BotContext>(config.TELEGRAM_BOT_TOKEN);
    const audioSources = new PrismaAudioSourceRepository(prisma);
    const audioDelivery = new AudioDeliveryService(
      audioSources,
      new AuthorizedAudioProviderRegistry([]),
      new GrammyAudioGateway(bot),
      config.TEMP_AUDIO_DIR,
      config.AUDIO_MAX_BYTES,
      metrics
    );
    const resolver = new TrackResolver(
      providers,
      new PrismaTrackRepository(prisma),
      new CanonicalMatcher(),
      audioDelivery
    );
    const trackRequests = new TrackRequestService(
      users,
      new InputClassifier(config.INPUT_MAX_LENGTH),
      resolver,
      history,
      analytics,
      audioDelivery,
      logger,
      metrics
    );
    configureBot(bot, {
      logger,
      metrics,
      idempotency: new TelegramUpdateIdempotencyStore(redis, config.IDEMPOTENCY_TTL_SECONDS),
      rateLimiter: new RateLimiter(
        new RedisRateLimitStore(redis),
        config.RATE_LIMIT_MAX_REQUESTS,
        config.RATE_LIMIT_WINDOW_SECONDS
      ),
      trackRequests,
      getHistory
    });

    if (hasPlaceholderTelegramToken(config)) {
      logger.warn(
        { event: "telegram_polling_skipped", status: "not_configured" },
        "Replace PUT_REAL_TOKEN_HERE in .env to start Telegram long polling"
      );
      return;
    }

    pollingStarted = true;
    void bot
      .start({
        onStart: () => {
          logger.info({ event: "telegram_bot_started", status: "running" }, "Telegram bot started");
          void bot?.api
            .setMyCommands([
              { command: "start", description: "Начать" },
              { command: "history", description: "Последние треки" },
              { command: "help", description: "Помощь" }
            ])
            .catch((error: unknown) => {
              logger.warn({ err: error, event: "telegram_commands_setup_failed" });
            });
        }
      })
      .catch((error: unknown) => {
        logger.fatal({ err: error, event: "telegram_polling_failed" }, "Telegram polling failed");
        void shutdown("telegram_polling_failed", 1);
      });
  } catch (error) {
    logger.fatal({ err: error, event: "bootstrap_failed" }, "Application bootstrap failed");
    await shutdown("bootstrap_failed", 1);
    throw error;
  }
}

async function connectInfrastructure(
  prisma: PrismaClient,
  redis: Redis,
  logger: Logger
): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  logger.info({ event: "postgres_connected", status: "ready" }, "PostgreSQL connected");
  await connectRedis(redis, logger);
}

async function closeRedis(redis: Redis): Promise<void> {
  if (redis.status === "end") {
    return;
  }
  if (redis.status === "wait") {
    redis.disconnect();
    return;
  }
  await redis.quit();
}

async function safely(
  operation: () => Promise<unknown> | undefined,
  logger: Logger,
  event: string
): Promise<void> {
  try {
    await operation();
  } catch (error) {
    logger.error({ err: error, event }, "Shutdown operation failed");
  }
}

void bootstrap().catch((error: unknown) => {
  fallbackLogger.fatal({ err: error, event: "process_failed" }, "Process failed to start");
  process.exitCode = 1;
});
