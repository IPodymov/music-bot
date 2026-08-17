import type { PrismaClient } from "@prisma/client";
import { AudioUnavailableError } from "../../../shared/errors/app-errors.js";
import type {
  AudioSource,
  AudioSourceRepository,
} from "../application/audio-delivery-service.js";

export class PrismaAudioSourceRepository implements AudioSourceRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  public async findDistributable(trackId: string): Promise<AudioSource | null> {
    const source = await this.prisma.audioSource.findFirst({
      where: { trackId, distributionAllowed: true },
      orderBy: [{ telegramFileId: "desc" }, { updatedAt: "desc" }],
    });
    if (!source) {
      return null;
    }
    return {
      id: source.id,
      trackId: source.trackId,
      provider: source.provider,
      externalId: source.externalId,
      ...(source.telegramFileId
        ? { telegramFileId: source.telegramFileId }
        : {}),
      distributionAllowed: source.distributionAllowed,
    };
  }

  public async saveTelegramFileId(
    sourceId: string,
    telegramFileId: string,
  ): Promise<void> {
    const result = await this.prisma.audioSource.updateMany({
      where: { id: sourceId, distributionAllowed: true },
      data: { telegramFileId },
    });
    if (result.count !== 1) {
      throw new AudioUnavailableError(
        "Audio distribution permission changed before delivery",
      );
    }
  }
}
