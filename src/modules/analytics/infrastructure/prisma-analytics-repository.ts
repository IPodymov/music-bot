import type { PrismaClient } from "@prisma/client";
import type {
  AnalyticsRepository,
  SearchEvent,
} from "../application/analytics-service.js";

export class PrismaAnalyticsRepository implements AnalyticsRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  public async record(event: SearchEvent): Promise<void> {
    await this.prisma.searchEvent.create({
      data: {
        id: event.id,
        userId: event.userId,
        trackId: event.trackId ?? null,
        inputType: event.inputType,
        inputProvider: event.inputProvider ?? null,
        inputHash: event.inputHash,
        status: event.status,
        latencyMs: event.latencyMs,
        createdAt: event.createdAt,
      },
    });
  }

  public async refreshTrackStats(trackId: string, now: Date): Promise<void> {
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1_000);
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1_000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1_000);
    const [searches1h, searches24h, searches7d, unique24h, unique7d] =
      await Promise.all([
        this.prisma.searchEvent.count({
          where: { trackId, createdAt: { gte: oneHourAgo } },
        }),
        this.prisma.searchEvent.count({
          where: { trackId, createdAt: { gte: oneDayAgo } },
        }),
        this.prisma.searchEvent.count({
          where: { trackId, createdAt: { gte: sevenDaysAgo } },
        }),
        this.prisma.searchEvent.findMany({
          where: { trackId, createdAt: { gte: oneDayAgo } },
          distinct: ["userId"],
          select: { userId: true },
        }),
        this.prisma.searchEvent.findMany({
          where: { trackId, createdAt: { gte: sevenDaysAgo } },
          distinct: ["userId"],
          select: { userId: true },
        }),
      ]);
    const data = {
      searches1h,
      searches24h,
      searches7d,
      uniqueUsers24h: unique24h.length,
      uniqueUsers7d: unique7d.length,
      trendScore: searches1h * 4 + searches24h + unique24h.length * 2,
    };
    await this.prisma.trackStats.upsert({
      where: { trackId },
      create: { trackId, ...data },
      update: data,
    });
  }
}
