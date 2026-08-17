import type { Logger } from "pino";
import {
  AppError,
  AudioUnavailableError,
  InvalidInputError,
  ProviderError,
  TrackNotFoundError,
} from "../shared/errors/app-errors.js";
import type { ProviderName } from "../shared/types/provider.js";
import type {
  AnalyticsService,
  SearchStatus,
} from "../modules/analytics/application/analytics-service.js";
import type { HistoryService } from "../modules/history/application/history-service.js";
import type { AudioDeliveryService } from "../modules/tracks/application/audio-delivery-service.js";
import type { TrackResolver } from "../modules/tracks/application/track-resolver.js";
import type { CanonicalTrack } from "../modules/tracks/domain/canonical-track.js";
import type {
  ClassifiedInput,
  InputClassifier,
} from "../modules/tracks/domain/input-classifier.js";
import type { UserRepository } from "../modules/users/application/user-repository.js";
import type { MetricsRegistry } from "../infrastructure/observability/metrics.js";

export type TrackRequest = {
  telegramId: string;
  language?: string;
  recipientId: string;
  input: string;
  requestId: string;
  telegramUpdateId: number;
};

export type TrackRequestResult = {
  internalUserId: string;
  track: CanonicalTrack;
  provider: ProviderName;
  matchConfidence: number;
  matchMethod: string;
  audioDelivered: boolean;
  status: "delivered" | "audio_unavailable";
};

export class TrackRequestService {
  public constructor(
    private readonly users: UserRepository,
    private readonly classifier: InputClassifier,
    private readonly resolver: TrackResolver,
    private readonly history: HistoryService,
    private readonly analytics: AnalyticsService,
    private readonly audioDelivery: AudioDeliveryService,
    private readonly logger: Logger,
    private readonly metrics: MetricsRegistry,
  ) {}

  public async handle(request: TrackRequest): Promise<TrackRequestResult> {
    const startedAt = performance.now();
    const user = await this.users.upsert({
      telegramId: request.telegramId,
      ...(request.language ? { language: request.language } : {}),
    });
    const classified = this.classifier.classify(request.input);

    let success:
      | {
          resolution: Awaited<ReturnType<TrackResolver["resolve"]>>;
          audioDelivered: boolean;
          status: "delivered" | "audio_unavailable";
        }
      | undefined;
    let failure: unknown;

    try {
      if (classified.type === "unknown") {
        throw new InvalidInputError();
      }
      const resolution = await this.resolver.resolve(classified);
      await this.history.record(user.id, resolution.track.id);
      const audioDelivered = await this.audioDelivery.deliver(
        request.recipientId,
        resolution.track.id,
      );
      const status = audioDelivered ? "delivered" : "audio_unavailable";
      success = { resolution, audioDelivered, status };
    } catch (error) {
      failure = error;
    }

    const latencyMs = Math.round(performance.now() - startedAt);
    const status = success?.status ?? statusForError(failure);
    await this.recordAnalytics({
      userId: user.id,
      ...(success ? { trackId: success.resolution.track.id } : {}),
      classified,
      rawInput: request.input,
      status,
      latencyMs,
      requestId: request.requestId,
    });
    if (failure !== undefined) {
      this.metrics.increment("track_resolution_failed_total", {
        status,
        provider: classified.provider ?? "none",
      });
      throw failure;
    }
    if (!success) {
      throw new Error("Track request ended without a result");
    }

    const { resolution, audioDelivered } = success;
    this.metrics.increment("track_resolution_total", {
      status,
      provider: resolution.sourceMetadata.provider,
    });
    this.metrics.observe("track_match_confidence", resolution.matchConfidence, {
      match_method: resolution.matchMethod,
    });
    this.logger.info(
      {
        event: "track_request_completed",
        requestId: request.requestId,
        telegramUpdateId: request.telegramUpdateId,
        internalUserId: user.id,
        provider: resolution.sourceMetadata.provider,
        trackId: resolution.track.id,
        latencyMs,
        status,
        matchConfidence: resolution.matchConfidence,
        matchMethod: resolution.matchMethod,
      },
      "Track request completed",
    );
    return {
      internalUserId: user.id,
      track: resolution.track,
      provider: resolution.sourceMetadata.provider,
      matchConfidence: resolution.matchConfidence,
      matchMethod: resolution.matchMethod,
      audioDelivered,
      status: success.status,
    };
  }

  private async recordAnalytics(input: {
    userId: string;
    trackId?: string;
    classified: ClassifiedInput;
    rawInput: string;
    status: SearchStatus;
    latencyMs: number;
    requestId: string;
  }): Promise<void> {
    try {
      await this.analytics.record({
        userId: input.userId,
        ...(input.trackId ? { trackId: input.trackId } : {}),
        inputType: input.classified.type,
        ...(input.classified.provider
          ? { inputProvider: input.classified.provider }
          : {}),
        input: input.classified.normalizedInput || input.rawInput.trim(),
        status: input.status,
        latencyMs: input.latencyMs,
      });
    } catch (error) {
      this.logger.error(
        {
          err: error,
          event: "search_event_record_failed",
          requestId: input.requestId,
        },
        "Failed to persist SearchEvent",
      );
      throw error;
    }
  }
}

function statusForError(error: unknown): SearchStatus {
  if (error instanceof InvalidInputError) {
    return "invalid_input";
  }
  if (error instanceof TrackNotFoundError) {
    return "not_found";
  }
  if (error instanceof AudioUnavailableError) {
    return "audio_unavailable";
  }
  if (error instanceof ProviderError || error instanceof AppError) {
    return "provider_error";
  }
  return "provider_error";
}
