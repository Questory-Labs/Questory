import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  SocialDomainSchema,
  type FriendRecommendation,
  type FriendRecommendationCreateSchema,
  type SocialOk,
} from "@questorylabs/shared";
import type { z } from "zod";
import { CacheService } from "../cache/cache.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { PrivacyService } from "../privacy/privacy.service";
import { FriendshipService } from "./friendship.service";
import { findSocialItem, triedRefs } from "./social-items";
import {
  CATCH_UP_RECOMMENDATIONS,
  RECOMMENDATION_LIMIT,
  REQUEST_NOTIFY_LOCK_SECONDS,
} from "./social.constants";
import { assertSocialBudget, SOCIAL_USER_SELECT, toSocialUser } from "./social.util";

const OK: SocialOk = { ok: true };

@Injectable()
export class RecommendationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly privacy: PrivacyService,
    private readonly friendships: FriendshipService,
    private readonly notifications: NotificationsService,
  ) {}

  async send(
    userId: string,
    input: z.output<typeof FriendRecommendationCreateSchema>,
  ): Promise<SocialOk> {
    const { friendId, domain, ref, note } = input;
    await this.friendships.requireFriend(userId, friendId);
    await assertSocialBudget(this.cache, `recommend:${userId}`, RECOMMENDATION_LIMIT);
    if (!(await this.privacy.enabledDomains()).includes(domain)) {
      throw new BadRequestException("That section is turned off on this server.");
    }
    const [item, tried, sender] = await Promise.all([
      findSocialItem(this.prisma, domain, ref),
      triedRefs(this.prisma, userId, domain, [ref], { includeHidden: false }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { personaName: true },
      }),
    ]);
    if (!item) throw new NotFoundException("Title not found");
    if (!tried.has(ref)) {
      throw new BadRequestException("You can only recommend things from your own history.");
    }
    const key = { fromUserId: userId, toUserId: friendId, domain, refId: ref };
    const fresh = { ...item, note, createdAt: new Date(), dismissedAt: null };
    await this.prisma.friendRecommendation.upsert({
      where: { fromUserId_toUserId_domain_refId: key },
      create: { ...key, ...fresh },
      update: fresh,
    });
    const lock = `social:recommend-notice:${userId}:${friendId}:${domain}:${ref}`;
    if (await this.cache.acquireLock(lock, REQUEST_NOTIFY_LOCK_SECONDS)) {
      await this.notifications.create(friendId, {
        type: "friend-recommendation",
        title: `${sender.personaName} recommends ${item.name}`,
        body: note || "It's waiting in Catch up.",
        href: "/friends/catch-up",
        mail: {
          id: "friend-recommendation",
          data: {
            friendId: userId,
            friendName: sender.personaName,
            domain,
            item: item.name,
            imageUrl: item.imageUrl,
            note: note || null,
          },
        },
      });
    }
    return OK;
  }

  async received(userId: string): Promise<FriendRecommendation[]> {
    const rows = await this.prisma.friendRecommendation.findMany({
      where: {
        toUserId: userId,
        dismissedAt: null,
        from: {
          OR: [
            { requestedFriendships: { some: { addresseeId: userId, status: "accepted" } } },
            { addressedFriendships: { some: { requesterId: userId, status: "accepted" } } },
          ],
        },
        domain: { in: await this.privacy.enabledDomains() },
      },
      include: { from: { select: SOCIAL_USER_SELECT } },
      orderBy: { createdAt: "desc" },
      take: CATCH_UP_RECOMMENDATIONS,
    });
    return rows.map((row) => ({
      id: row.id,
      from: toSocialUser(row.from),
      domain: SocialDomainSchema.parse(row.domain),
      ref: row.refId,
      name: row.name,
      imageUrl: row.imageUrl,
      note: row.note,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async dismiss(userId: string, id: string): Promise<SocialOk> {
    const result = await this.prisma.friendRecommendation.updateMany({
      where: { id, toUserId: userId, dismissedAt: null },
      data: { dismissedAt: new Date() },
    });
    if (result.count === 0) throw new NotFoundException("Recommendation not found");
    return OK;
  }
}
