export type AppUser = {
  id: string;
  telegramId: string;
  language?: string;
  createdAt: Date;
  lastSeenAt: Date;
};

export type UpsertUserInput = {
  telegramId: string;
  language?: string;
};

export interface UserRepository {
  upsert(input: UpsertUserInput): Promise<AppUser>;
  findByTelegramId(telegramId: string): Promise<AppUser | null>;
}
