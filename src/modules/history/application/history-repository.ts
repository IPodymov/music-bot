import type { CanonicalTrack } from "../../tracks/domain/canonical-track.js";

export type HistoryPageOptions = {
  limit: number;
  before?: Date;
};

export type HistoryEntry = {
  track: CanonicalTrack;
  firstRequestedAt: Date;
  lastRequestedAt: Date;
  requestCount: number;
};

export type HistoryPage = {
  items: HistoryEntry[];
  nextCursor?: Date;
};

export interface UserTrackHistoryRepository {
  record(userId: string, trackId: string, requestedAt: Date): Promise<void>;
  listRecent(userId: string, options: HistoryPageOptions): Promise<HistoryPage>;
}
