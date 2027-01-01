import {
  FestivalSchema,
  festivalsForCountry,
  type Festival,
  type RecapSettings,
} from "@questorylabs/shared";
import { parseStringArray, stringifyStringArray } from "../lib/json-arrays";
import { normalizePriceCountry } from "../lib/currency";
import type { PrismaService } from "../prisma/prisma.service";

export const RECAP_USER_PREFIX = "recap.monthly.user:";
export const RECAP_FESTIVALS_PREFIX = "recap.festivals.user:";

export const recapUserKeys = (userId: string): string[] => [
  `${RECAP_USER_PREFIX}${userId}`,
  `${RECAP_FESTIVALS_PREFIX}${userId}`,
];

export async function loadFestivals(
  prisma: PrismaService,
  userId: string,
): Promise<Pick<RecapSettings, "festivals" | "festivalsFromCountry" | "country">> {
  const [row, user] = await Promise.all([
    prisma.appConfig.findUnique({ where: { key: `${RECAP_FESTIVALS_PREFIX}${userId}` } }),
    prisma.user.findUnique({ where: { id: userId }, select: { countryCode: true } }),
  ]);
  const country = normalizePriceCountry(user?.countryCode);
  const chosen = row
    ? parseStringArray(row.value).filter(
        (id): id is Festival => FestivalSchema.safeParse(id).success,
      )
    : null;
  return {
    festivals: chosen ?? festivalsForCountry(country),
    festivalsFromCountry: chosen === null,
    country,
  };
}

export async function saveFestivals(
  prisma: PrismaService,
  userId: string,
  festivals: Festival[] | null,
): Promise<void> {
  const key = `${RECAP_FESTIVALS_PREFIX}${userId}`;
  if (festivals === null) {
    await prisma.appConfig.deleteMany({ where: { key } });
    return;
  }
  const value = stringifyStringArray([...new Set(festivals)]);
  await prisma.appConfig.upsert({ where: { key }, create: { key, value }, update: { value } });
}
