import type { Bot } from "grammy";
import type { TrackRequestService } from "../../app/track-request-service.js";
import type { BotContext } from "../context.js";
import { formatTrackResponse } from "../messages/messages.js";

export function registerTrackRequestHandler(
  bot: Bot<BotContext>,
  trackRequests: TrackRequestService,
): void {
  bot.on("message:text", async (context) => {
    if (!context.from || !context.chat) {
      return;
    }
    const result = await trackRequests.handle({
      telegramId: context.from.id.toString(),
      ...(context.from.language_code
        ? { language: context.from.language_code }
        : {}),
      recipientId: context.chat.id.toString(),
      input: context.message.text,
      requestId: context.requestState.requestId,
      telegramUpdateId: context.update.update_id,
    });
    context.requestState.internalUserId = result.internalUserId;
    context.requestState.provider = result.provider;
    context.requestState.trackId = result.track.id;
    context.requestState.status = result.status;
    await context.reply(formatTrackResponse(result));
  });
}
