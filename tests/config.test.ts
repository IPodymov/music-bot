import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/app/config.js";

describe("loadConfig", () => {
  it("fails clearly when mandatory variables are absent", () => {
    expect(() => loadConfig({ NODE_ENV: "production" })).toThrow(
      "Invalid environment configuration"
    );
  });

  it("parses required variables and central defaults", () => {
    const config = loadConfig({
      NODE_ENV: "test",
      TELEGRAM_BOT_TOKEN: "test-token",
      DATABASE_URL: "postgresql://user:pass@database:5432/app",
      REDIS_URL: "redis://redis:6379"
    });
    expect(config.PORT).toBe(3_000);
    expect(config.RATE_LIMIT_MAX_REQUESTS).toBe(10);
    expect(config.SPOTIFY_CLIENT_ID).toBeUndefined();
  });
});
