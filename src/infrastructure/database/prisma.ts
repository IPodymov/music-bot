import { PrismaClient } from "@prisma/client";
import type { Logger } from "pino";

export function createPrismaClient(logger: Logger): PrismaClient {
  logger.debug({ event: "prisma_client_created" }, "Prisma client created");
  return new PrismaClient();
}
