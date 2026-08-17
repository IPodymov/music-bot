import type { HistoryPage } from "./history-repository.js";
import type { HistoryService } from "./history-service.js";
import type { UserRepository } from "../../users/application/user-repository.js";

export class GetHistoryService {
  public constructor(
    private readonly users: UserRepository,
    private readonly history: HistoryService,
  ) {}

  public async execute(input: {
    telegramId: string;
    language?: string;
    limit: number;
    before?: Date;
  }): Promise<{ internalUserId: string; page: HistoryPage }> {
    const user = await this.users.upsert({
      telegramId: input.telegramId,
      ...(input.language ? { language: input.language } : {}),
    });
    const page = await this.history.listRecent(user.id, {
      limit: input.limit,
      ...(input.before ? { before: input.before } : {}),
    });
    return { internalUserId: user.id, page };
  }
}
