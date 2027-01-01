import { Injectable } from "@nestjs/common";
import {
  SOCIAL_DOMAINS,
  type CompareDomain,
  type CompareItem,
  type ProfileCompare,
  type SocialDomain,
  type UntriedItem,
} from "@questorylabs/shared";
import { PrismaService } from "../prisma/prisma.service";
import { PrivacyService } from "../privacy/privacy.service";
import { FriendshipService } from "./friendship.service";
import { isLoved, triedRefs } from "./social-items";
import { SocialStatsService } from "./social-stats.service";
import {
  COMPARE_ITEMS,
  UNTRIED_CANDIDATES,
  UNTRIED_ITEMS,
  UNTRIED_PER_DOMAIN,
} from "./social.constants";
import { SOCIAL_USER_SELECT, toSocialUser } from "./social.util";
import type { PeriodStats, UserStats } from "./stats/stats.types";

export const comparePeriod = (you: PeriodStats, friend: PeriodStats): CompareDomain["year"] => {
  const mine = new Map(you.items.map((item) => [item.ref, item]));
  const items = friend.items
    .flatMap((item): CompareItem[] => {
      const own = mine.get(item.ref);
      if (!own || own.unit !== item.unit) return [];
      const { ref, name, imageUrl, unit } = item;
      return [{ ref, name, imageUrl, unit, you: own.value, friend: item.value }];
    })
    .sort(
      (a, b) =>
        Math.min(b.you, b.friend) - Math.min(a.you, a.friend) || a.name.localeCompare(b.name),
    )
    .slice(0, COMPARE_ITEMS);
  return { total: { you: Math.round(you.total), friend: Math.round(friend.total) }, items };
};

@Injectable()
export class CompareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly privacy: PrivacyService,
    private readonly stats: SocialStatsService,
    private readonly friendships: FriendshipService,
  ) {}

  async compare(userId: string, friendId: string): Promise<ProfileCompare> {
    await this.friendships.requireFriend(userId, friendId);
    const visible = await this.privacy.visibleSections(await this.privacy.get(friendId), "friend");
    const domains = SOCIAL_DOMAINS.filter((domain) => visible.has(domain));
    const [friend, mine, theirs] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: friendId }, select: SOCIAL_USER_SELECT }),
      this.stats.get(userId),
      this.stats.get(friendId),
    ]);
    const [friendLoves, youLove] = await Promise.all([
      this.untried(domains, theirs, userId, true),
      this.untried(domains, mine, friendId, false),
    ]);
    return {
      friend: toSocialUser(friend),
      domains: domains
        .filter((domain) => theirs[domain].all.total > 0)
        .map((domain) => ({
          domain,
          unit: mine[domain].unit,
          year: comparePeriod(mine[domain].year, theirs[domain].year),
          all: comparePeriod(mine[domain].all, theirs[domain].all),
        })),
      friendLoves,
      youLove,
    };
  }

  private async untried(
    domains: SocialDomain[],
    source: UserStats,
    byUserId: string,
    includeHidden: boolean,
  ): Promise<UntriedItem[]> {
    const perDomain = await Promise.all(
      domains.map(async (domain) => {
        const loved = source[domain].all.items
          .filter((item) => isLoved(domain, item))
          .slice(0, UNTRIED_CANDIDATES);
        const tried = await triedRefs(
          this.prisma,
          byUserId,
          domain,
          loved.map((item) => item.ref),
          { includeHidden },
        );
        return loved
          .filter((item) => !tried.has(item.ref))
          .slice(0, UNTRIED_PER_DOMAIN)
          .map((item) => ({ ...item, domain }));
      }),
    );
    return Array.from({ length: UNTRIED_PER_DOMAIN }, (_, i) =>
      perDomain.flatMap((items) => (items[i] ? [items[i]] : [])),
    )
      .flat()
      .slice(0, UNTRIED_ITEMS);
  }
}
