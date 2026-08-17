import { InputFile, type Bot } from "grammy";
import type { TelegramAudioGateway } from "../../modules/tracks/application/audio-delivery-service.js";
import type { BotContext } from "../context.js";

export class GrammyAudioGateway implements TelegramAudioGateway {
  public constructor(private readonly bot: Bot<BotContext>) {}

  public async sendByFileId(
    recipientId: string,
    telegramFileId: string,
  ): Promise<void> {
    await this.bot.api.sendAudio(recipientId, telegramFileId);
  }

  public async sendByFilePath(
    recipientId: string,
    filePath: string,
  ): Promise<string> {
    const message = await this.bot.api.sendAudio(
      recipientId,
      new InputFile(filePath),
    );
    return message.audio.file_id;
  }
}
