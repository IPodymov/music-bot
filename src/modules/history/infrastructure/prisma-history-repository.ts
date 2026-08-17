import type { Prisma, PrismaClient } from "@prisma/client";
import type { CanonicalTrack } from "../../tracks/domain/canonical-track.js";
import type {
  HistoryPage,
  HistoryPageOptions,
  UserTrackHistoryRepository,
} from "../application/history-repository.js";

const historyInclude = {
  track: {
    include: {
      album: true,
      artists: { include: { artist: true }, orderBy: { position: "asc" } },
    },
  },
} satisfies Prisma.UserTrackHistoryInclude;

type HistoryRow = Prisma.UserTrackHistoryGetPayload<{
  include: typeof historyInclude;
}>;

export class PrismaUserTrackHistoryRepository implements UserTrackHistoryRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  public async record(
    userId: string,
    trackId: string,
    requestedAt: Date,
  ): Promise<void> {
    await this.prisma.userTrackHistory.upsert({
      where: { userId_trackId: { userId, trackId } },
      create: {
        userId,
        trackId,
        firstRequestedAt: requestedAt,
        lastRequestedAt: requestedAt,
        requestCount: 1,
      },
      update: {
        lastRequestedAt: requestedAt,
        requestCount: { increment: 1 },
      },
    });
  }

  public async listRecent(
    userId: string,
    options: HistoryPageOptions,
  ): Promise<HistoryPage> {
    const rows = await this.prisma.userTrackHistory.findMany({
      where: {
        userId,
        ...(options.before ? { lastRequestedAt: { lt: options.before } } : {}),
      },
      include: historyInclude,
      orderBy: { lastRequestedAt: "desc" },
      take: options.limit,
    });
    const items = rows.map(mapHistoryRow);
    const last = rows.at(-1);
    return {
      items,
      ...(rows.length === options.limit && last
        ? { nextCursor: last.lastRequestedAt }
        : {}),
    };
  }
}

function mapHistoryRow(row: HistoryRow) {
  return {
    track: mapHistoryTrack(row),
    firstRequestedAt: row.firstRequestedAt,
    lastRequestedAt: row.lastRequestedAt,
    requestCount: row.requestCount,
  };
}

function mapHistoryTrack(row: HistoryRow): CanonicalTrack {
  return {
    id: row.track.id,
    title: row.track.title,
    normalizedTitle: row.track.normalizedTitle,
    artists: row.track.artists.map(({ artist }) => ({
      id: artist.id,
      name: artist.name,
    })),
    ...(row.track.album
      ? { album: { id: row.track.album.id, title: row.track.album.title } }
      : {}),
    ...(row.track.durationMs !== null
      ? { durationMs: row.track.durationMs }
      : {}),
    ...(row.track.isrc ? { isrc: row.track.isrc } : {}),
  };
}
