import type { BotError } from "grammy";
import type { Logger } from "pino";
import { AppError } from "../../shared/errors/app-errors.js";
import type { BotContext } from "../context.js";

export async function handleBotError(
  error: BotError<BotContext>,
  logger: Logger,
): Promise<void> {
  const cause = error.error;
  const appError = cause instanceof AppError ? cause : null;
  error.ctx.requestState.status = appError?.code ?? "INTERNAL_ERROR";
  logger.error(
    {
      err: cause,
      event: "bot_update_failed",
      requestId: error.ctx.requestState.requestId,
      telegramUpdateId: error.ctx.update.update_id,
      internalUserId: error.ctx.requestState.internalUserId,
      provider: error.ctx.requestState.provider,
      trackId: error.ctx.requestState.trackId,
      latencyMs: Math.round(
        performance.now() - error.ctx.requestState.startedAt,
      ),
      status: appError?.code ?? "INTERNAL_ERROR",
    },
    "Telegram update failed",
  );

  if (!error.ctx.chat) {
    return;
  }
  const message =
    appError?.userMessage ?? "Что-то пошло не так. Попробуйте позже.";
  try {
    await error.ctx.reply(message);
  } catch (replyError) {
    logger.error(
      {
        err: replyError,
        event: "bot_error_reply_failed",
        requestId: error.ctx.requestState.requestId,
      },
      "Failed to send safe error response",
    );
  }
}
