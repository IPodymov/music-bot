import { config as loadDotEnv } from "dotenv";
import { z } from "zod";

loadDotEnv({ quiet: true });

const optionalCredential = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(1).optional()
);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  TELEGRAM_BOT_TOKEN: z.string().min(1),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  INPUT_MAX_LENGTH: z.coerce.number().int().min(1).max(4_096).default(2_048),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(10),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(30),
  IDEMPOTENCY_TTL_SECONDS: z.coerce.number().int().positive().default(86_400),
  PROVIDER_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(3_600),
  PROVIDER_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(100).default(5_000),
  AUDIO_MAX_BYTES: z.coerce.number().int().positive().default(50_000_000),
  TEMP_AUDIO_DIR: z.string().min(1).default("/tmp/musicbot"),
  SPOTIFY_CLIENT_ID: optionalCredential,
  SPOTIFY_CLIENT_SECRET: optionalCredential,
  APPLE_MUSIC_TEAM_ID: optionalCredential,
  APPLE_MUSIC_KEY_ID: optionalCredential,
  APPLE_MUSIC_PRIVATE_KEY: optionalCredential,
  DEEZER_APP_ID: optionalCredential,
  DEEZER_APP_SECRET: optionalCredential,
  SOUNDCLOUD_CLIENT_ID: optionalCredential
});

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = envSchema.safeParse(environment);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid environment configuration. Check: ${fields}`);
  }
  return result.data;
}

export function hasPlaceholderTelegramToken(config: AppConfig): boolean {
  return config.TELEGRAM_BOT_TOKEN === "PUT_REAL_TOKEN_HERE";
}
