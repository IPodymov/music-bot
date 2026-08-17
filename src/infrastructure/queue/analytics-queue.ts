import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import type { Logger } from "pino";
import { z } from "zod";
import type { MetricsRegistry } from "../observability/metrics.js";
import type {
  AnalyticsJobQueue,
  AnalyticsRepository,
} from "../../modules/analytics/application/analytics-service.js";

const queueName = "analytics-aggregation";
const trackStatsJobSchema = z.object({ trackId: z.string().uuid() });
type TrackStatsJob = z.infer<typeof trackStatsJobSchema>;

export type QueueInfrastructure = {
  queue: AnalyticsJobQueue;
  close(): Promise<void>;
};

export function createQueueInfrastructure(
  redisUrl: string,
  analyticsRepository: AnalyticsRepository,
  logger: Logger,
  metrics: MetricsRegistry,
): QueueInfrastructure {
  const queueConnection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const workerConnection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const bullQueue = new Queue<TrackStatsJob>(queueName, {
    connection: queueConnection,
  });
  const worker = new Worker<TrackStatsJob>(
    queueName,
    async (job) => {
      const data = trackStatsJobSchema.parse(job.data);
      const startedAt = performance.now();
      await analyticsRepository.refreshTrackStats(data.trackId, new Date());
      const durationMs = Math.round(performance.now() - startedAt);
      metrics.observe("queue_job_duration", durationMs, { queue: queueName });
      logger.info(
        {
          event: "queue_job_completed",
          queue: queueName,
          jobId: job.id,
          trackId: data.trackId,
          latencyMs: durationMs,
          status: "completed",
        },
        "Analytics job completed",
      );
    },
    { connection: workerConnection, concurrency: 2 },
  );

  worker.on("completed", () => {
    refreshQueueDepth(bullQueue, metrics, logger);
  });

  worker.on("failed", (job, error) => {
    refreshQueueDepth(bullQueue, metrics, logger);
    logger.error(
      {
        err: error,
        event: "queue_job_failed",
        queue: queueName,
        jobId: job?.id,
        status: "failed",
      },
      "Analytics job failed",
    );
  });

  logger.info(
    { event: "queue_worker_started", queue: queueName, status: "running" },
    "Analytics queue worker started",
  );

  return {
    queue: {
      async enqueueTrackStatsRefresh(eventId, trackId) {
        await bullQueue.add(
          "refresh-track-stats",
          { trackId },
          {
            jobId: eventId,
            attempts: 3,
            backoff: { type: "exponential", delay: 500 },
            removeOnComplete: 100,
            removeOnFail: 500,
          },
        );
        await updateQueueDepth(bullQueue, metrics);
      },
    },
    async close() {
      await worker.close();
      await bullQueue.close();
      await Promise.allSettled([
        queueConnection.quit(),
        workerConnection.quit(),
      ]);
    },
  };
}

function refreshQueueDepth(
  queue: Queue<TrackStatsJob>,
  metrics: MetricsRegistry,
  logger: Logger,
): void {
  void updateQueueDepth(queue, metrics).catch((error: unknown) => {
    logger.warn(
      { err: error, event: "queue_depth_update_failed", queue: queueName },
      "Failed to update queue depth metric",
    );
  });
}

async function updateQueueDepth(
  queue: Queue<TrackStatsJob>,
  metrics: MetricsRegistry,
): Promise<void> {
  const counts = await queue.getJobCounts("wait", "active", "delayed");
  metrics.set(
    "queue_depth",
    (counts.wait ?? 0) + (counts.active ?? 0) + (counts.delayed ?? 0),
    {
      queue: queueName,
    },
  );
}
