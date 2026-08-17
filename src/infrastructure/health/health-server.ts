import { createServer, type Server } from "node:http";
import type { PrismaClient } from "@prisma/client";
import type { Redis } from "ioredis";
import type { Logger } from "pino";
import type { MetricsRegistry } from "../observability/metrics.js";

export type HealthServer = {
  close(): Promise<void>;
};

export async function startHealthServer(
  port: number,
  prisma: PrismaClient,
  redis: Redis,
  metrics: MetricsRegistry,
  logger: Logger,
): Promise<HealthServer> {
  const server = createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    if (request.method !== "GET") {
      response
        .writeHead(405)
        .end(JSON.stringify({ status: "method_not_allowed" }));
      return;
    }
    if (request.url === "/health") {
      response.writeHead(200).end(JSON.stringify({ status: "ok" }));
      return;
    }
    if (request.url === "/ready") {
      try {
        await Promise.all([prisma.$queryRaw`SELECT 1`, redis.ping()]);
        response.writeHead(200).end(JSON.stringify({ status: "ready" }));
      } catch {
        response.writeHead(503).end(JSON.stringify({ status: "not_ready" }));
      }
      return;
    }
    if (request.url === "/metrics") {
      response.setHeader(
        "Content-Type",
        "text/plain; version=0.0.4; charset=utf-8",
      );
      response.writeHead(200).end(metrics.render());
      return;
    }
    response.writeHead(404).end(JSON.stringify({ status: "not_found" }));
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "0.0.0.0", () => {
      server.off("error", reject);
      resolve();
    });
  });
  logger.info(
    { event: "health_server_started", port },
    "Health server started",
  );
  return { close: () => closeServer(server) };
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
