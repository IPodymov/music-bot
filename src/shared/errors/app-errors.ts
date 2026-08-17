export abstract class AppError extends Error {
  public abstract readonly code: string;
  public abstract readonly userMessage: string;

  protected constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class InvalidInputError extends AppError {
  public readonly code = "INVALID_INPUT";
  public readonly userMessage =
    "Не удалось распознать запрос. Отправьте ссылку на трек или текст вида «исполнитель — трек».";

  public constructor(message = "Input is invalid") {
    super(message);
  }
}

export class TrackNotFoundError extends AppError {
  public readonly code = "TRACK_NOT_FOUND";
  public readonly userMessage = "Не удалось уверенно найти этот трек.";

  public constructor(message = "Track was not found") {
    super(message);
  }
}

export class ProviderError extends AppError {
  public readonly code: string;
  public readonly userMessage: string =
    "Музыкальный сервис временно недоступен. Попробуйте позже.";

  public constructor(
    public readonly provider: string,
    code: string,
    public readonly retryable: boolean,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.code = code;
  }
}

export class ProviderNotConfiguredError extends ProviderError {
  public override readonly userMessage: string =
    "Поддержка этого музыкального сервиса пока не настроена.";

  public constructor(provider: string) {
    super(
      provider,
      "PROVIDER_NOT_CONFIGURED",
      false,
      `${provider} is not configured`,
    );
  }
}

export class RateLimitError extends AppError {
  public readonly code = "RATE_LIMITED";
  public readonly userMessage =
    "Слишком много запросов. Попробуйте немного позже.";

  public constructor() {
    super("Rate limit exceeded");
  }
}

export class AudioUnavailableError extends AppError {
  public readonly code = "AUDIO_UNAVAILABLE";
  public readonly userMessage = "Аудиофайл для этого трека сейчас недоступен.";

  public constructor(message = "No distributable audio source is available") {
    super(message);
  }
}
