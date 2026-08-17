import pino, { type Logger } from "pino";
import type { AppConfig } from "../../app/config.js";

const redactedPaths = [
  "TELEGRAM_BOT_TOKEN",
  "SPOTIFY_CLIENT_SECRET",
  "APPLE_MUSIC_PRIVATE_KEY",
  "token",
  "accessToken",
  "authorization",
  "headers.authorization",
  "req.headers.authorization",
  "*.token",
  "*.accessToken",
  "*.password",
  "*.secret",
];

export function createLogger(config: AppConfig): Logger {
  return pino({
    level: config.LOG_LEVEL,
    base: {
      service: "telegram-music-resolver",
      environment: config.NODE_ENV,
    },
    redact: {
      paths: redactedPaths,
      censor: "[REDACTED]",
    },
  });
}
