import { Injectable, InternalServerErrorException } from "@nestjs/common";
import { randomInt } from "node:crypto";
import {
  FRIEND_CODE_ALPHABET,
  FRIEND_CODE_LENGTH,
  normalizeFriendCode,
  type FriendCodeResponse,
} from "@questorylabs/shared";
import { CacheService } from "../cache/cache.service";
import { publicWebUrl } from "../notifications/delivery/notification-delivery.constants";
import { PrismaService } from "../prisma/prisma.service";
import { PrivacyService } from "../privacy/privacy.service";
import { FRIEND_CODE_ATTEMPTS, FRIEND_CODE_REGENERATE_LIMIT } from "./social.constants";
import { assertSocialBudget, isUniqueViolation, SOCIAL_USER_SELECT } from "./social.util";

export const generateFriendCode = (): string =>
  Array.from(
    { length: FRIEND_CODE_LENGTH },
    () => FRIEND_CODE_ALPHABET[randomInt(FRIEND_CODE_ALPHABET.length)],
  ).join("");

@Injectable()
export class FriendCodeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly privacy: PrivacyService,
    private readonly cache: CacheService,
  ) {}

  async get(userId: string): Promise<FriendCodeResponse> {
    const existing = await this.prisma.friendCode.findUnique({ where: { userId } });
    return this.respond(userId, existing?.code ?? (await this.save(userId, false)));
  }

  async regenerate(userId: string): Promise<FriendCodeResponse> {
    await assertSocialBudget(this.cache, `code:${userId}`, FRIEND_CODE_REGENERATE_LIMIT);
    return this.respond(userId, await this.save(userId, true));
  }

  async findOwner(input: string) {
    const code = normalizeFriendCode(input);
    if (!code) return null;
    const row = await this.prisma.friendCode.findUnique({
      where: { code },
      select: { user: { select: SOCIAL_USER_SELECT } },
    });
    return row?.user ?? null;
  }

  private async respond(userId: string, code: string): Promise<FriendCodeResponse> {
    const { profileLinkEnabled } = await this.privacy.get(userId);
    return { code, url: `${publicWebUrl()}/u/${code}`, linkEnabled: profileLinkEnabled };
  }

  private async save(userId: string, replace: boolean): Promise<string> {
    for (let attempt = 0; attempt < FRIEND_CODE_ATTEMPTS; attempt += 1) {
      const code = generateFriendCode();
      try {
        const row = await this.prisma.friendCode.upsert({
          where: { userId },
          create: { userId, code },
          update: replace ? { code, createdAt: new Date() } : {},
        });
        return row.code;
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    throw new InternalServerErrorException("Could not create a friend code");
  }
}
