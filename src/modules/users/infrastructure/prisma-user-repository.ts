import type { PrismaClient, User } from "@prisma/client";
import type {
  AppUser,
  UpsertUserInput,
  UserRepository,
} from "../application/user-repository.js";

export class PrismaUserRepository implements UserRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  public async upsert(input: UpsertUserInput): Promise<AppUser> {
    const telegramId = BigInt(input.telegramId);
    const user = await this.prisma.user.upsert({
      where: { telegramId },
      create: {
        telegramId,
        language: input.language ?? null,
      },
      update: {
        lastSeenAt: new Date(),
        ...(input.language ? { language: input.language } : {}),
      },
    });
    return mapUser(user);
  }

  public async findByTelegramId(telegramId: string): Promise<AppUser | null> {
    const user = await this.prisma.user.findUnique({
      where: { telegramId: BigInt(telegramId) },
    });
    return user ? mapUser(user) : null;
  }
}

function mapUser(user: User): AppUser {
  return {
    id: user.id,
    telegramId: user.telegramId.toString(),
    ...(user.language ? { language: user.language } : {}),
    createdAt: user.createdAt,
    lastSeenAt: user.lastSeenAt,
  };
}
