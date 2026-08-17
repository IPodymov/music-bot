import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { PrismaUserTrackHistoryRepository } from "../src/modules/history/infrastructure/prisma-history-repository.js";

describe("PrismaUserTrackHistoryRepository", () => {
  it("creates first-request state and atomically increments repeat requests", async () => {
    const upsert = vi.fn().mockResolvedValue(undefined);
    const prisma = { userTrackHistory: { upsert } } as unknown as PrismaClient;
    const repository = new PrismaUserTrackHistoryRepository(prisma);
    const first = new Date("2026-08-17T10:00:00.000Z");
    const repeat = new Date("2026-08-17T11:00:00.000Z");

    await repository.record("user-1", "track-1", first);
    await repository.record("user-1", "track-1", repeat);

    expect(upsert).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        create: expect.objectContaining({
          firstRequestedAt: first,
          lastRequestedAt: first,
          requestCount: 1
        }),
        update: {
          lastRequestedAt: first,
          requestCount: { increment: 1 }
        }
      })
    );
    expect(upsert).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        update: {
          lastRequestedAt: repeat,
          requestCount: { increment: 1 }
        }
      })
    );
  });
});
