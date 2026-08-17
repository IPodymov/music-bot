import type {
  HistoryPage,
  HistoryPageOptions,
  UserTrackHistoryRepository
} from "./history-repository.js";

export class HistoryService {
  public constructor(private readonly repository: UserTrackHistoryRepository) {}

  public record(userId: string, trackId: string, requestedAt = new Date()): Promise<void> {
    return this.repository.record(userId, trackId, requestedAt);
  }

  public listRecent(userId: string, options: HistoryPageOptions): Promise<HistoryPage> {
    return this.repository.listRecent(userId, options);
  }
}
