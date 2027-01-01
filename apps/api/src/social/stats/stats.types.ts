import type { SocialDomain, SocialItem, SocialUnit } from "@questorylabs/shared";
import type { PrismaService } from "../../prisma/prisma.service";

export type PeriodStats = { total: number; items: SocialItem[] };

export type DomainStats = {
  unit: SocialUnit;
  year: PeriodStats;
  all: PeriodStats;
  days: [string, number][];
};

export type UserStats = Record<SocialDomain, DomainStats>;

export type StatsCollector = (
  prisma: PrismaService,
  userId: string,
  since: Date,
) => Promise<DomainStats>;
