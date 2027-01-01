import { Injectable, NotFoundException } from "@nestjs/common";
import {
  SOCIAL_DOMAINS,
  type FriendProfile,
  type PrivacySection,
  type PrivacyViewer,
  type ProfileSection,
  type SharedProfile,
  type SocialActivity,
  type SocialWishlistItem,
} from "@questorylabs/shared";
import { PrismaService } from "../prisma/prisma.service";
import { PrivacyService } from "../privacy/privacy.service";
import { ActivityService } from "./activity.service";
import { FriendCodeService } from "./friend-code.service";
import { FriendshipService } from "./friendship.service";
import { buildProfileDays, SocialStatsService } from "./social-stats.service";
import {
  FAVORITE_RANK,
  PROFILE_COMMON_ITEMS,
  PROFILE_TOP_ITEMS,
  PROFILE_WISHLIST_ITEMS,
  QUERY_CHUNK,
  WISHLIST_QUERY_LIMIT,
} from "./social.constants";
import type { UserStats } from "./stats/stats.types";

type WishlistEntry = Omit<SocialWishlistItem, "shared">;

const hasData = (stats: UserStats[keyof UserStats]): boolean =>
  stats.all.total > 0 || stats.all.items.length > 0;

export const buildSections = (
  stats: UserStats,
  visible: ReadonlySet<string>,
  viewerStats: UserStats | null,
): ProfileSection[] =>
  SOCIAL_DOMAINS.filter((domain) => visible.has(domain) && hasData(stats[domain])).map((domain) => {
    const own = stats[domain];
    const period = own.year.total > 0 && own.year.items.length > 0 ? "year" : "all";
    const shared = new Set(viewerStats?.[domain].all.items.map((item) => item.ref));
    return {
      domain,
      period,
      total: Math.round(own[period].total),
      unit: own.unit,
      items: own[period].items
        .slice(0, PROFILE_TOP_ITEMS)
        .map((item) => ({ ...item, shared: shared.has(item.ref) })),
    };
  });

@Injectable()
export class SocialProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly privacy: PrivacyService,
    private readonly stats: SocialStatsService,
    private readonly activity: ActivityService,
    private readonly friendships: FriendshipService,
    private readonly codes: FriendCodeService,
  ) {}

  async friend(userId: string, friendId: string): Promise<FriendProfile> {
    const { since } = await this.friendships.requireFriend(userId, friendId);
    const record = await this.privacy.get(friendId);
    const visible = await this.privacy.visibleSections(record, "friend");
    const [mine, theirs, myWishlist, live] = await Promise.all([
      this.stats.get(userId),
      this.stats.get(friendId),
      visible.has("wishlist") ? this.wishlist(userId) : [],
      this.activity.playingOnSteam(userId, [
        { userId: friendId, visible, discoverable: record.steamDiscoverable },
      ]),
    ]);
    const wanted = new Set(myWishlist.map((item) => item.ref));
    const { profile, wishlist } = await this.build(friendId, visible, {
      viewerStats: mine,
      wanted,
      live: live.get(friendId),
    });
    return {
      ...profile,
      userId: friendId,
      friendsSince: since.toISOString(),
      common: {
        playTogether: visible.has("games") ? await this.playTogether(userId, friendId) : [],
        favorites: this.favorites(mine, theirs, visible),
        wishlist: wishlist.filter((item) => item.shared).slice(0, PROFILE_COMMON_ITEMS),
      },
    };
  }

  async byCode(code: string): Promise<SharedProfile> {
    const owner = await this.codes.findOwner(code);
    const record = owner ? await this.privacy.get(owner.id) : null;
    if (!owner || !record?.profileLinkEnabled) throw new NotFoundException("Profile not found");
    const visible = await this.privacy.visibleSections(record, "link");
    return (await this.build(owner.id, visible)).profile;
  }

  async preview(userId: string, viewer: PrivacyViewer): Promise<SharedProfile> {
    const visible = await this.privacy.visibleSections(await this.privacy.get(userId), viewer);
    return (await this.build(userId, visible)).profile;
  }

  private async build(
    ownerId: string,
    visible: Set<PrivacySection>,
    viewer: {
      viewerStats?: UserStats;
      wanted?: Set<string>;
      live?: SocialActivity;
    } = {},
  ): Promise<{ profile: SharedProfile; wishlist: SocialWishlistItem[] }> {
    const [owner, stats, activity, entries] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: ownerId },
        select: { personaName: true, avatarUrl: true, createdAt: true },
      }),
      this.stats.get(ownerId),
      viewer.live ?? this.activity.latest(ownerId, visible),
      visible.has("wishlist") ? this.wishlist(ownerId) : [],
    ]);
    const wishlist = entries.map((item) => ({
      ...item,
      shared: viewer.wanted?.has(item.ref) ?? false,
    }));
    return {
      wishlist,
      profile: {
        name: owner.personaName,
        avatarUrl: owner.avatarUrl,
        memberSince: owner.createdAt.toISOString(),
        activity,
        days: buildProfileDays(stats, visible),
        sections: buildSections(stats, visible, viewer.viewerStats ?? null),
        wishlist: wishlist.length
          ? { total: wishlist.length, items: wishlist.slice(0, PROFILE_WISHLIST_ITEMS) }
          : null,
      },
    };
  }

  private async wishlist(userId: string): Promise<WishlistEntry[]> {
    const rows = await this.prisma.wishlistItem.findMany({
      where: { userId },
      select: {
        store: true,
        externalId: true,
        appId: true,
        gameId: true,
        name: true,
        headerImage: true,
        discountPercent: true,
        game: { select: { name: true, headerImage: true } },
      },
      orderBy: [{ priority: "asc" }, { dateAdded: "desc" }],
      take: WISHLIST_QUERY_LIMIT,
    });
    const items = new Map<string, WishlistEntry>();
    for (const row of rows) {
      const name = row.game?.name ?? row.name;
      const ref =
        row.gameId ?? (row.appId != null ? `app:${row.appId}` : `${row.store}:${row.externalId}`);
      if (!name || items.has(ref)) continue;
      items.set(ref, {
        ref,
        name,
        imageUrl: row.headerImage ?? row.game?.headerImage ?? null,
        discountPercent: row.discountPercent,
      });
    }
    return [...items.values()];
  }

  private favorites(
    mine: UserStats,
    theirs: UserStats,
    visible: ReadonlySet<string>,
  ): FriendProfile["common"]["favorites"] {
    return SOCIAL_DOMAINS.filter((domain) => visible.has(domain))
      .flatMap((domain) => {
        const myRanks = new Map(
          mine[domain].all.items.slice(0, FAVORITE_RANK).map((item, rank) => [item.ref, rank]),
        );
        return theirs[domain].all.items.slice(0, FAVORITE_RANK).flatMap((item, rank) => {
          const myRank = myRanks.get(item.ref);
          return myRank == null ? [] : [{ domain, item, rank: rank + myRank }];
        });
      })
      .sort((a, b) => a.rank - b.rank)
      .slice(0, PROFILE_COMMON_ITEMS)
      .map(({ domain, item }) => ({
        domain,
        ref: item.ref,
        name: item.name,
        imageUrl: item.imageUrl,
      }));
  }

  private async playTogether(
    userId: string,
    friendId: string,
  ): Promise<FriendProfile["common"]["playTogether"]> {
    const rows = await this.prisma.game.findMany({
      where: {
        AND: [userId, friendId].map((id) => ({
          libraryEntries: { some: { userId: id, hidden: false } },
        })),
        OR: [{ multiplayerCaps: { not: "[]" } }, { categories: { contains: "Co-op" } }],
      },
      select: {
        id: true,
        name: true,
        headerImage: true,
        libraryEntries: {
          where: { userId: { in: [userId, friendId] } },
          select: { playtimeForever: true },
        },
      },
      take: QUERY_CHUNK,
    });
    const played = (row: (typeof rows)[number]) =>
      row.libraryEntries.reduce((sum, entry) => sum + entry.playtimeForever, 0);
    return rows
      .sort((a, b) => played(b) - played(a) || a.name.localeCompare(b.name))
      .slice(0, PROFILE_COMMON_ITEMS)
      .map((row) => ({
        domain: "games",
        ref: row.id,
        name: row.name,
        imageUrl: row.headerImage,
      }));
  }
}
