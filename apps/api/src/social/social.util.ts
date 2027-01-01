import { HttpException, HttpStatus } from "@nestjs/common";
import type { SocialUser } from "@questorylabs/shared";
import type { CacheService } from "../cache/cache.service";

export const SOCIAL_USER_SELECT = { id: true, personaName: true, avatarUrl: true } as const;

type UserRow = { id: string; personaName: string; avatarUrl: string | null };

export const toSocialUser = (row: UserRow): SocialUser => ({
  userId: row.id,
  name: row.personaName,
  avatarUrl: row.avatarUrl,
});

export const pairKeyOf = (a: string, b: string): string => [a, b].sort().join(":");

export const chunked = <T>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

export const isUniqueViolation = (err: unknown): boolean =>
  typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2002";

export const assertSocialBudget = async (
  cache: CacheService,
  key: string,
  limit: { max: number; windowSeconds: number },
): Promise<void> => {
  const hits = await cache.incr(`social:limit:${key}`, limit.windowSeconds);
  if (hits > limit.max) {
    throw new HttpException(
      { message: "Too many attempts. Try again later." },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
};
