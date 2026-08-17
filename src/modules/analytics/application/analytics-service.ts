import { createHash, randomUUID } from "node:crypto";
import type { InputType } from "../../tracks/domain/input-classifier.js";
import type { ProviderName } from "../../../shared/types/provider.js";

export type SearchStatus =
  | "resolved"
  | "not_found"
  | "provider_error"
  | "invalid_input"
  | "audio_unavailable"
  | "delivered";

export type SearchEvent = {
  id: string;
  userId: string;
  trackId?: string;
  inputType: InputType;
  inputProvider?: ProviderName;
  inputHash: string;
  status: SearchStatus;
  latencyMs: number;
  createdAt: Date;
};

export interface AnalyticsRepository {
  record(event: SearchEvent): Promise<void>;
  refreshTrackStats(trackId: string, now: Date): Promise<void>;
}

export interface AnalyticsJobQueue {
  enqueueTrackStatsRefresh(eventId: string, trackId: string): Promise<void>;
}

export class AnalyticsService {
  public constructor(
    private readonly repository: AnalyticsRepository,
    private readonly queue: AnalyticsJobQueue,
  ) {}

  public async record(
    event: Omit<SearchEvent, "id" | "createdAt" | "inputHash"> & {
      input: string;
    },
  ): Promise<SearchEvent> {
    const searchEvent: SearchEvent = {
      id: randomUUID(),
      userId: event.userId,
      ...(event.trackId ? { trackId: event.trackId } : {}),
      inputType: event.inputType,
      ...(event.inputProvider ? { inputProvider: event.inputProvider } : {}),
      inputHash: createHash("sha256").update(event.input).digest("hex"),
      status: event.status,
      latencyMs: event.latencyMs,
      createdAt: new Date(),
    };
    await this.repository.record(searchEvent);
    if (searchEvent.trackId) {
      await this.queue.enqueueTrackStatsRefresh(
        searchEvent.id,
        searchEvent.trackId,
      );
    }
    return searchEvent;
  }
}
