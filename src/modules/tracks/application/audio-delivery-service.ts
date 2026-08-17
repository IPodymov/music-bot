import { mkdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { AudioUnavailableError } from "../../../shared/errors/app-errors.js";
import type { AudioAvailabilityResolver } from "./track-repository.js";
import type { MetricsRegistry } from "../../../infrastructure/observability/metrics.js";

export type AudioSource = {
  id: string;
  trackId: string;
  provider: string;
  externalId: string;
  telegramFileId?: string;
  distributionAllowed: boolean;
};

export interface AudioSourceRepository {
  findDistributable(trackId: string): Promise<AudioSource | null>;
  saveTelegramFileId(sourceId: string, telegramFileId: string): Promise<void>;
}

export interface AuthorizedAudioProvider {
  readonly name: string;
  downloadToFile(externalId: string, destinationPath: string): Promise<void>;
}

export interface TelegramAudioGateway {
  sendByFileId(recipientId: string, telegramFileId: string): Promise<void>;
  sendByFilePath(recipientId: string, filePath: string): Promise<string>;
}

export class AuthorizedAudioProviderRegistry {
  private readonly providers: ReadonlyMap<string, AuthorizedAudioProvider>;

  public constructor(providers: readonly AuthorizedAudioProvider[]) {
    this.providers = new Map(
      providers.map((provider) => [provider.name, provider]),
    );
  }

  public get(provider: string): AuthorizedAudioProvider | null {
    return this.providers.get(provider) ?? null;
  }
}

export class AudioDeliveryService implements AudioAvailabilityResolver {
  public constructor(
    private readonly sources: AudioSourceRepository,
    private readonly providers: AuthorizedAudioProviderRegistry,
    private readonly telegram: TelegramAudioGateway,
    private readonly tempDirectory: string,
    private readonly maxBytes: number,
    private readonly metrics: MetricsRegistry,
  ) {}

  public async isAvailable(trackId: string): Promise<boolean> {
    return (await this.sources.findDistributable(trackId)) !== null;
  }

  public async deliver(recipientId: string, trackId: string): Promise<boolean> {
    const source = await this.sources.findDistributable(trackId);
    if (!source || source.distributionAllowed !== true) {
      this.metrics.increment("audio_delivery_failed_total", {
        reason: "not_allowed",
      });
      return false;
    }

    if (source.telegramFileId) {
      await this.telegram.sendByFileId(recipientId, source.telegramFileId);
      this.metrics.increment("audio_delivery_total", {
        mode: "telegram_file_id",
      });
      return true;
    }

    const provider = this.providers.get(source.provider);
    if (!provider) {
      this.metrics.increment("audio_delivery_failed_total", {
        reason: "provider_unavailable",
      });
      return false;
    }

    await mkdir(this.tempDirectory, { recursive: true, mode: 0o700 });
    const temporaryPath = join(this.tempDirectory, `${randomUUID()}.audio`);
    try {
      await provider.downloadToFile(source.externalId, temporaryPath);
      const downloaded = await stat(temporaryPath);
      if (
        !downloaded.isFile() ||
        downloaded.size === 0 ||
        downloaded.size > this.maxBytes
      ) {
        throw new AudioUnavailableError(
          "Authorized audio provider returned an invalid file",
        );
      }
      const telegramFileId = await this.telegram.sendByFilePath(
        recipientId,
        temporaryPath,
      );
      await this.sources.saveTelegramFileId(source.id, telegramFileId);
      this.metrics.increment("audio_delivery_total", {
        mode: "temporary_file",
      });
      return true;
    } catch (error) {
      this.metrics.increment("audio_delivery_failed_total", {
        reason: "delivery_error",
      });
      throw error;
    } finally {
      await rm(temporaryPath, { force: true });
    }
  }
}
