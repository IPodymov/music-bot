import { describe, expect, it, vi } from "vitest";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AudioDeliveryService,
  AuthorizedAudioProviderRegistry,
  type AudioSourceRepository,
  type AuthorizedAudioProvider,
  type TelegramAudioGateway
} from "../src/modules/tracks/application/audio-delivery-service.js";
import { MetricsRegistry } from "../src/infrastructure/observability/metrics.js";

describe("AudioDeliveryService", () => {
  it("fails closed when distribution is not explicitly allowed", async () => {
    const repository: AudioSourceRepository = {
      findDistributable: async () => ({
        id: "source-1",
        trackId: "track-1",
        provider: "lawful-provider",
        externalId: "external-1",
        telegramFileId: "telegram-file",
        distributionAllowed: false
      }),
      saveTelegramFileId: async () => undefined
    };
    const gateway = createGateway();
    const service = new AudioDeliveryService(
      repository,
      new AuthorizedAudioProviderRegistry([]),
      gateway,
      "/tmp/musicbot-tests",
      1_000,
      new MetricsRegistry()
    );

    await expect(service.deliver("chat-1", "track-1")).resolves.toBe(false);
    expect(gateway.sendByFileId).not.toHaveBeenCalled();
  });

  it("reuses a Telegram file_id for an allowed source", async () => {
    const repository: AudioSourceRepository = {
      findDistributable: async () => ({
        id: "source-1",
        trackId: "track-1",
        provider: "lawful-provider",
        externalId: "external-1",
        telegramFileId: "telegram-file",
        distributionAllowed: true
      }),
      saveTelegramFileId: async () => undefined
    };
    const gateway = createGateway();
    const service = new AudioDeliveryService(
      repository,
      new AuthorizedAudioProviderRegistry([]),
      gateway,
      "/tmp/musicbot-tests",
      1_000,
      new MetricsRegistry()
    );

    await expect(service.deliver("chat-1", "track-1")).resolves.toBe(true);
    expect(gateway.sendByFileId).toHaveBeenCalledWith("chat-1", "telegram-file");
  });

  it("always deletes a temporary file when Telegram delivery fails", async () => {
    const directory = await mkdtemp(join(tmpdir(), "musicbot-audio-test-"));
    let downloadedPath = "";
    const provider: AuthorizedAudioProvider = {
      name: "lawful-provider",
      async downloadToFile(_externalId, destinationPath) {
        downloadedPath = destinationPath;
        await writeFile(destinationPath, Buffer.from("authorized test audio"));
      }
    };
    const repository: AudioSourceRepository = {
      findDistributable: async () => ({
        id: "source-1",
        trackId: "track-1",
        provider: provider.name,
        externalId: "opaque-external-id",
        distributionAllowed: true
      }),
      saveTelegramFileId: async () => undefined
    };
    const gateway = createGateway();
    gateway.sendByFilePath.mockRejectedValueOnce(new Error("Telegram unavailable"));
    const service = new AudioDeliveryService(
      repository,
      new AuthorizedAudioProviderRegistry([provider]),
      gateway,
      directory,
      1_000,
      new MetricsRegistry()
    );

    try {
      await expect(service.deliver("chat-1", "track-1")).rejects.toThrow("Telegram unavailable");
      await expect(access(downloadedPath)).rejects.toThrow();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

function createGateway(): TelegramAudioGateway & {
  sendByFileId: ReturnType<typeof vi.fn>;
  sendByFilePath: ReturnType<typeof vi.fn>;
} {
  return {
    sendByFileId: vi.fn().mockResolvedValue(undefined),
    sendByFilePath: vi.fn().mockResolvedValue("new-file-id")
  };
}
