import { z } from "zod";

export const ProviderNameSchema = z.enum([
  "spotify",
  "apple_music",
  "deezer",
  "tidal",
  "youtube_music",
  "soundcloud",
]);

export type ProviderName = z.infer<typeof ProviderNameSchema>;

export const ProviderTrackMetadataSchema = z.object({
  provider: ProviderNameSchema,
  providerTrackId: z.string().min(1),
  canonicalUrl: z.string().url().optional(),
  title: z.string().min(1),
  artists: z.array(z.string().min(1)).min(1),
  album: z.string().min(1).optional(),
  durationMs: z.number().int().positive().optional(),
  isrc: z.string().min(1).optional(),
});

export type ProviderTrackMetadata = z.infer<typeof ProviderTrackMetadataSchema>;
