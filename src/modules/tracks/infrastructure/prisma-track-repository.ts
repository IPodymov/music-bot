import { Prisma, type PrismaClient } from "@prisma/client";
import type { ProviderTrackMetadata } from "../../../shared/types/provider.js";
import type { TrackRepository } from "../application/track-repository.js";
import type { CanonicalTrack } from "../domain/canonical-track.js";
import {
  normalizeIsrc,
  normalizeTrackText,
} from "../domain/track-normalization.js";

const trackInclude = Prisma.validator<Prisma.TrackInclude>()({
  album: true,
  artists: { include: { artist: true }, orderBy: { position: "asc" } },
  sources: true,
});

type TrackRow = Prisma.TrackGetPayload<{ include: typeof trackInclude }>;

export class PrismaTrackRepository implements TrackRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  public async findByIsrc(isrc: string): Promise<CanonicalTrack | null> {
    const track = await this.prisma.track.findFirst({
      where: { isrc: normalizeIsrc(isrc) },
      include: trackInclude,
      orderBy: { createdAt: "asc" },
    });
    return track ? mapTrack(track) : null;
  }

  public async findBySource(
    provider: string,
    providerTrackId: string,
  ): Promise<CanonicalTrack | null> {
    const source = await this.prisma.trackSource.findUnique({
      where: { provider_providerTrackId: { provider, providerTrackId } },
      include: { track: { include: trackInclude } },
    });
    return source ? mapTrack(source.track) : null;
  }

  public async findCandidates(
    normalizedTitle: string,
    limit: number,
  ): Promise<CanonicalTrack[]> {
    const firstToken =
      normalizedTitle.split(" ").find(Boolean) ?? normalizedTitle;
    const tracks = await this.prisma.track.findMany({
      where: {
        OR: [
          { normalizedTitle },
          { normalizedTitle: { contains: firstToken, mode: "insensitive" } },
        ],
      },
      include: trackInclude,
      take: limit,
      orderBy: { updatedAt: "desc" },
    });
    return tracks.map(mapTrack);
  }

  public async create(
    metadata: ProviderTrackMetadata,
  ): Promise<CanonicalTrack> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const album = metadata.album
          ? ((await transaction.album.findFirst({
              where: { title: { equals: metadata.album, mode: "insensitive" } },
            })) ??
            (await transaction.album.create({
              data: { title: metadata.album },
            })))
          : null;

        const artists = [];
        for (const artistName of metadata.artists) {
          const normalizedName = normalizeTrackText(artistName);
          artists.push(
            await transaction.artist.upsert({
              where: { normalizedName },
              create: { name: artistName, normalizedName },
              update: {},
            }),
          );
        }

        const track = await transaction.track.create({
          data: {
            title: metadata.title,
            normalizedTitle: normalizeTrackText(metadata.title),
            durationMs: metadata.durationMs ?? null,
            isrc: metadata.isrc ? normalizeIsrc(metadata.isrc) : null,
            ...(album ? { albumId: album.id } : {}),
            artists: {
              create: artists.map((artist, position) => ({
                artistId: artist.id,
                position,
              })),
            },
            sources: {
              create: sourceData(metadata),
            },
          },
          include: trackInclude,
        });
        return mapTrack(track);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const existing = await this.findBySource(
          metadata.provider,
          metadata.providerTrackId,
        );
        if (existing) {
          return existing;
        }
      }
      throw error;
    }
  }

  public async attachSource(
    trackId: string,
    metadata: ProviderTrackMetadata,
  ): Promise<void> {
    await this.prisma.trackSource.upsert({
      where: {
        provider_providerTrackId: {
          provider: metadata.provider,
          providerTrackId: metadata.providerTrackId,
        },
      },
      create: { trackId, ...sourceData(metadata) },
      update: {
        canonicalUrl: metadata.canonicalUrl ?? null,
        metadataJson: metadataToJson(metadata),
      },
    });
  }
}

function sourceData(metadata: ProviderTrackMetadata) {
  return {
    provider: metadata.provider,
    providerTrackId: metadata.providerTrackId,
    canonicalUrl: metadata.canonicalUrl ?? null,
    metadataJson: metadataToJson(metadata),
  };
}

function metadataToJson(
  metadata: ProviderTrackMetadata,
): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(metadata)) as Prisma.InputJsonValue;
}

function mapTrack(track: TrackRow): CanonicalTrack {
  return {
    id: track.id,
    title: track.title,
    normalizedTitle: track.normalizedTitle,
    artists: track.artists.map(({ artist }) => ({
      id: artist.id,
      name: artist.name,
    })),
    ...(track.album
      ? { album: { id: track.album.id, title: track.album.title } }
      : {}),
    ...(track.durationMs !== null ? { durationMs: track.durationMs } : {}),
    ...(track.isrc ? { isrc: track.isrc } : {}),
    sources: track.sources.map((source) => ({
      provider: source.provider,
      providerTrackId: source.providerTrackId,
    })),
  };
}
