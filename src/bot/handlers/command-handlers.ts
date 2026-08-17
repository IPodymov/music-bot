import type { Bot } from "grammy";
import type { GetHistoryService } from "../../modules/history/application/get-history-service.js";
import type { BotContext } from "../context.js";
import {
  formatHistory,
  helpMessage,
  startMessage,
} from "../messages/messages.js";

export function registerCommandHandlers(
  bot: Bot<BotContext>,
  getHistory: GetHistoryService,
): void {
  bot.command("start", async (context) => {
    context.requestState.status = "start";
    await context.reply(startMessage);
  });

  bot.command("help", async (context) => {
    context.requestState.status = "help";
    await context.reply(helpMessage);
  });

  bot.command("history", async (context) => {
    if (!context.from) {
      return;
    }
    const result = await getHistory.execute({
      telegramId: context.from.id.toString(),
      ...(context.from.language_code
        ? { language: context.from.language_code }
        : {}),
      limit: 10,
    });
    context.requestState.internalUserId = result.internalUserId;
    context.requestState.status = "history";
    await context.reply(formatHistory(result.page));
  });
}
