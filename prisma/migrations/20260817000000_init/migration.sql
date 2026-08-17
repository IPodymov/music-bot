-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "telegram_id" BIGINT NOT NULL,
    "language" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "artists" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalized_name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "artists_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "albums" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "albums_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tracks" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "normalized_title" TEXT NOT NULL,
    "duration_ms" INTEGER,
    "isrc" TEXT,
    "album_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "tracks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "track_artists" (
    "track_id" TEXT NOT NULL,
    "artist_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    CONSTRAINT "track_artists_pkey" PRIMARY KEY ("track_id", "artist_id")
);

CREATE TABLE "track_sources" (
    "id" TEXT NOT NULL,
    "track_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_track_id" TEXT NOT NULL,
    "canonical_url" TEXT,
    "metadata_json" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "track_sources_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "search_events" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "track_id" TEXT,
    "input_type" TEXT NOT NULL,
    "input_provider" TEXT,
    "input_hash" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "latency_ms" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "search_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "user_track_history" (
    "user_id" TEXT NOT NULL,
    "track_id" TEXT NOT NULL,
    "first_requested_at" TIMESTAMP(3) NOT NULL,
    "last_requested_at" TIMESTAMP(3) NOT NULL,
    "request_count" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "user_track_history_pkey" PRIMARY KEY ("user_id", "track_id")
);

CREATE TABLE "track_stats" (
    "track_id" TEXT NOT NULL,
    "searches_1h" INTEGER NOT NULL DEFAULT 0,
    "searches_24h" INTEGER NOT NULL DEFAULT 0,
    "searches_7d" INTEGER NOT NULL DEFAULT 0,
    "unique_users_24h" INTEGER NOT NULL DEFAULT 0,
    "unique_users_7d" INTEGER NOT NULL DEFAULT 0,
    "trend_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "track_stats_pkey" PRIMARY KEY ("track_id")
);

CREATE TABLE "audio_sources" (
    "id" TEXT NOT NULL,
    "track_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "telegram_file_id" TEXT,
    "distribution_allowed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "audio_sources_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_telegram_id_key" ON "users"("telegram_id");
CREATE UNIQUE INDEX "artists_normalized_name_key" ON "artists"("normalized_name");
CREATE INDEX "artists_name_idx" ON "artists"("name");
CREATE INDEX "albums_title_idx" ON "albums"("title");
CREATE INDEX "tracks_isrc_idx" ON "tracks"("isrc");
CREATE INDEX "tracks_normalized_title_idx" ON "tracks"("normalized_title");
CREATE UNIQUE INDEX "track_artists_track_id_position_key" ON "track_artists"("track_id", "position");
CREATE INDEX "track_sources_track_id_idx" ON "track_sources"("track_id");
CREATE UNIQUE INDEX "track_sources_provider_provider_track_id_key" ON "track_sources"("provider", "provider_track_id");
CREATE INDEX "search_events_user_id_created_at_idx" ON "search_events"("user_id", "created_at");
CREATE INDEX "search_events_track_id_created_at_idx" ON "search_events"("track_id", "created_at");
CREATE INDEX "search_events_status_created_at_idx" ON "search_events"("status", "created_at");
CREATE INDEX "user_track_history_user_id_last_requested_at_idx" ON "user_track_history"("user_id", "last_requested_at");
CREATE INDEX "audio_sources_track_id_distribution_allowed_idx" ON "audio_sources"("track_id", "distribution_allowed");
CREATE UNIQUE INDEX "audio_sources_provider_external_id_key" ON "audio_sources"("provider", "external_id");

ALTER TABLE "tracks" ADD CONSTRAINT "tracks_album_id_fkey" FOREIGN KEY ("album_id") REFERENCES "albums"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "track_artists" ADD CONSTRAINT "track_artists_track_id_fkey" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "track_artists" ADD CONSTRAINT "track_artists_artist_id_fkey" FOREIGN KEY ("artist_id") REFERENCES "artists"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "track_sources" ADD CONSTRAINT "track_sources_track_id_fkey" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "search_events" ADD CONSTRAINT "search_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "search_events" ADD CONSTRAINT "search_events_track_id_fkey" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "user_track_history" ADD CONSTRAINT "user_track_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_track_history" ADD CONSTRAINT "user_track_history_track_id_fkey" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "track_stats" ADD CONSTRAINT "track_stats_track_id_fkey" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "audio_sources" ADD CONSTRAINT "audio_sources_track_id_fkey" FOREIGN KEY ("track_id") REFERENCES "tracks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
