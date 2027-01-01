import { Injectable, NotFoundException } from "@nestjs/common";
import {
  SOCIAL_DOMAINS,
  type AwaySummary,
  type CatchUpItem,
  type CatchUpRef,
  type CatchUpResponse,
  type PrivacySection,
  type SocialOk,
  type SocialUser,
} from "@questorylabs/shared";
import { PrismaService } from "../prisma/prisma.service";
import { PrivacyService } from "../privacy/privacy.service";
import { AWAY_LOADERS } from "./catch-up-away";
import { BEHIND_LOADERS, rankBehind } from "./catch-up-behind";
import { FriendshipService } from "./friendship.service";
import { RecommendationService } from "./recommendation.service";
import { findSocialItem } from "./social-items";
import {
  AWAY_FACTS,
  AWAY_FIRST_DAYS,
  AWAY_MAX_DAYS,
  AWAY_ROLL_MS,
  CATCH_UP_AWAY_FRIENDS,
  CATCH_UP_FRIENDS,
  CATCH_UP_TITLES,
} from "./social.constants";
import { SOCIAL_USER_SELECT, toSocialUser } from "./social.util";

const OK: SocialOk = { ok: true };
const DAY_MS = 86_400_000;

export const awayWindow = (
  state: { since: Date; seenAt: Date } | null,
  now: Date,
): { since: Date; rolled: boolean } => {
  if (!state) return { since: new Date(now.getTime() - AWAY_FIRST_DAYS * DAY_MS), rolled: true };
  const rolled = now.getTime() - state.seenAt.getTime() > AWAY_ROLL_MS;
  const since = rolled ? state.seenAt : state.since;
  const earliest = now.getTime() - AWAY_MAX_DAYS * DAY_MS;
  return { since: new Date(Math.max(since.getTime(), earliest)), rolled };
};

@Injectable()
export class CatchUpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly privacy: PrivacyService,
    private readonly friendships: FriendshipService,
    private readonly recommendations: RecommendationService,
  ) {}

  async get(userId: string, now = new Date()): Promise<CatchUpResponse> {
    const [friendIds, state] = await Promise.all([
      this.friendships.acceptedIds(userId, CATCH_UP_FRIENDS),
      this.prisma.catchUpState.findUnique({ where: { userId } }),
    ]);
    const { since } = awayWindow(state, now);
    const [users, records, recommendations] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: friendIds } },
        select: SOCIAL_USER_SELECT,
      }),
      this.privacy.getMany(friendIds),
      this.recommendations.received(userId),
    ]);
    const byId = new Map(users.map((user) => [user.id, toSocialUser(user)]));
    const visible = new Map<string, Set<PrivacySection>>();
    for (const [id, record] of records) {
      visible.set(id, await this.privacy.visibleSections(record, "friend"));
    }
    const sharing = (section: PrivacySection, ids: string[]) =>
      ids.filter((id) => visible.get(id)?.has(section));
    const [behind, away] = await Promise.all([
      this.behind(userId, byId, (section) => sharing(section, friendIds)),
      this.away(byId, since, (section) =>
        sharing(section, sharing("activity", friendIds).slice(0, CATCH_UP_AWAY_FRIENDS)),
      ),
    ]);
    return { since: since.toISOString(), recommendations, behind, away };
  }

  async seen(userId: string, now = new Date()): Promise<SocialOk> {
    const state = await this.prisma.catchUpState.findUnique({ where: { userId } });
    const { since, rolled } = awayWindow(state, now);
    if (rolled) {
      await this.prisma.catchUpState.upsert({
        where: { userId },
        create: { userId, since, seenAt: now },
        update: { since, seenAt: now },
      });
    }
    return OK;
  }

  async hide(userId: string, { domain, ref }: CatchUpRef): Promise<SocialOk> {
    if (!(await findSocialItem(this.prisma, domain, ref))) {
      throw new NotFoundException("Title not found");
    }
    const key = { userId, domain, refId: ref };
    await this.prisma.catchUpHidden.upsert({
      where: { userId_domain_refId: key },
      create: key,
      update: {},
    });
    return OK;
  }

  async unhide(userId: string, { domain, ref }: CatchUpRef): Promise<SocialOk> {
    await this.prisma.catchUpHidden.deleteMany({ where: { userId, domain, refId: ref } });
    return OK;
  }

  private async behind(
    userId: string,
    users: Map<string, SocialUser>,
    sharing: (section: PrivacySection) => string[],
  ): Promise<CatchUpItem[]> {
    const hidden = await this.prisma.catchUpHidden.findMany({
      where: { userId },
      select: { domain: true, refId: true },
      orderBy: { createdAt: "desc" },
      take: CATCH_UP_TITLES,
    });
    const candidates = await Promise.all(
      SOCIAL_DOMAINS.map((domain) =>
        BEHIND_LOADERS[domain]?.(
          this.prisma,
          userId,
          sharing(domain),
          hidden.filter((row) => row.domain === domain).map((row) => row.refId),
        ),
      ),
    );
    return rankBehind(
      candidates.flatMap((items) => items ?? []),
      users,
    );
  }

  private async away(
    users: Map<string, SocialUser>,
    since: Date,
    sharing: (section: PrivacySection) => string[],
  ): Promise<AwaySummary[]> {
    const facts = (
      await Promise.all(
        SOCIAL_DOMAINS.map((domain) => {
          const ids = sharing(domain);
          return ids.length ? AWAY_LOADERS[domain](this.prisma, ids, since) : [];
        }),
      )
    ).flat();
    return [...users.values()]
      .map((user) => {
        const own = facts
          .filter((item) => item.userId === user.userId)
          .sort((a, b) => b.minutes - a.minutes);
        return {
          user,
          minutes: own.reduce((sum, item) => sum + item.minutes, 0),
          facts: own.slice(0, AWAY_FACTS).map((item) => item.fact),
        };
      })
      .filter((summary) => summary.facts.length > 0)
      .sort((a, b) => b.minutes - a.minutes)
      .map(({ user, facts: top }) => ({ user, facts: top }));
  }
}
