import { Injectable } from "@nestjs/common";
import { SOCIAL_DOMAINS, type ProfileDay, type SocialDomain } from "@questorylabs/shared";
import { CacheService } from "../cache/cache.service";
import { PrismaService } from "../prisma/prisma.service";
import { DAY_LEVEL_MINUTES, STATS_TTL_SECONDS, STATS_YEAR_DAYS } from "./social.constants";
import { collectGamesStats } from "./stats/games-stats";
import { collectMusicStats } from "./stats/music-stats";
import { collectReadStats } from "./stats/read-stats";
import type { StatsCollector, UserStats } from "./stats/stats.types";
import { collectWatchStats } from "./stats/watch-stats";

const COLLECTORS: Record<SocialDomain, StatsCollector> = {
  games: collectGamesStats,
  music: collectMusicStats,
  watch: collectWatchStats,
  read: collectReadStats,
};

export const yearStart = (now: Date): Date =>
  new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (STATS_YEAR_DAYS - 1)),
  );

export const buildProfileDays = (
  stats: UserStats,
  visible: ReadonlySet<string>,
): ProfileDay[] => {
  const byDate = new Map<string, { domain: SocialDomain; top: number; total: number }>();
  for (const domain of SOCIAL_DOMAINS) {
    if (!visible.has(domain)) continue;
    for (const [date, minutes] of stats[domain].days) {
      const day = byDate.get(date);
      if (!day) byDate.set(date, { domain, top: minutes, total: minutes });
      else {
        day.total += minutes;
        if (minutes > day.top) Object.assign(day, { domain, top: minutes });
      }
    }
  }
  return [...byDate]
    .filter(([, day]) => day.total > 0)
    .map(([date, day]) => ({
      date,
      domain: day.domain,
      level: DAY_LEVEL_MINUTES.filter((min) => day.total >= min).length,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
};

@Injectable()
export class SocialStatsService {
  private readonly running = new Map<string, Promise<UserStats>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async get(userId: string): Promise<UserStats> {
    const cached = await this.cache.getJson<UserStats>(this.key(userId));
    if (cached) return cached;
    const running = this.running.get(userId);
    if (running) return running;
    const load = this.load(userId).finally(() => this.running.delete(userId));
    this.running.set(userId, load);
    return load;
  }

  private key(userId: string): string {
    return `social:stats:${userId}`;
  }

  private async load(userId: string): Promise<UserStats> {
    const since = yearStart(new Date());
    const [games, music, watch, read] = await Promise.all(
      SOCIAL_DOMAINS.map((domain) => COLLECTORS[domain](this.prisma, userId, since)),
    );
    const stats: UserStats = { games: games!, music: music!, watch: watch!, read: read! };
    await this.cache.setJson(this.key(userId), stats, STATS_TTL_SECONDS);
    return stats;
  }
}
