import { Injectable } from "@nestjs/common";
import type {
  FriendSuggestionList,
  PrivacySection,
  QuestoryFriend,
  QuestoryFriendList,
} from "@questorylabs/shared";
import { PrismaService } from "../prisma/prisma.service";
import { PrivacyService } from "../privacy/privacy.service";
import { ActivityService } from "./activity.service";
import {
  SOCIAL_FRIENDS_PAGE_MAX,
  SOCIAL_FRIENDS_PAGE_SIZE,
  STEAM_FRIEND_LIMIT,
  SUGGESTION_LIMIT,
} from "./social.constants";
import { chunked, pairKeyOf, SOCIAL_USER_SELECT, toSocialUser } from "./social.util";

const STEAM_ID_CHUNK = 500;

@Injectable()
export class SocialFriendsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly privacy: PrivacyService,
    private readonly activity: ActivityService,
  ) {}

  async list(
    userId: string,
    opts: { page?: number; pageSize?: number } = {},
  ): Promise<QuestoryFriendList> {
    const page = Math.max(opts.page ?? 1, 1);
    const pageSize = Math.min(
      Math.max(opts.pageSize ?? SOCIAL_FRIENDS_PAGE_SIZE, 1),
      SOCIAL_FRIENDS_PAGE_MAX,
    );
    const where = {
      status: "accepted",
      OR: [{ requesterId: userId }, { addresseeId: userId }],
    };
    const [total, rows] = await Promise.all([
      this.prisma.userFriendship.count({ where }),
      this.prisma.userFriendship.findMany({
        where,
        include: {
          requester: { select: SOCIAL_USER_SELECT },
          addressee: { select: SOCIAL_USER_SELECT },
        },
        orderBy: [{ respondedAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    const friends = rows.map((row) => ({
      user: row.requesterId === userId ? row.addressee : row.requester,
      since: row.respondedAt ?? row.createdAt,
    }));
    const records = await this.privacy.getMany(friends.map((f) => f.user.id));
    const visible = new Map<string, Set<PrivacySection>>();
    for (const [id, record] of records) {
      visible.set(id, await this.privacy.visibleSections(record, "friend"));
    }
    const live = await this.activity.playingOnSteam(
      userId,
      friends.map(({ user }) => ({
        userId: user.id,
        visible: visible.get(user.id)!,
        discoverable: records.get(user.id)!.steamDiscoverable,
      })),
    );
    const items: QuestoryFriend[] = await Promise.all(
      friends.map(async ({ user, since }) => {
        const sections = visible.get(user.id)!;
        const [activity, common] = await Promise.all([
          live.get(user.id) ?? this.activity.latest(user.id, sections),
          this.common(userId, user.id, sections),
        ]);
        return { user: toSocialUser(user), since: since.toISOString(), activity, common };
      }),
    );
    items.sort(
      (a, b) =>
        Number(b.activity?.live ?? false) - Number(a.activity?.live ?? false) ||
        (b.activity?.at ?? "").localeCompare(a.activity?.at ?? "") ||
        a.user.name.localeCompare(b.user.name),
    );
    return { items, total, page, pageSize };
  }

  async suggestions(userId: string): Promise<FriendSuggestionList> {
    const [account, steamFriends] = await Promise.all([
      this.prisma.account.findFirst({
        where: { userId, provider: "steam" },
        select: { id: true },
      }),
      this.prisma.friendship.findMany({
        where: { userId },
        select: { friendSteamId: true, personaName: true, avatarUrl: true },
        orderBy: { personaName: "asc" },
        take: STEAM_FRIEND_LIMIT,
      }),
    ]);
    if (!account || !steamFriends.length) {
      return { items: [], steamLinked: account != null, otherSteamFriends: 0 };
    }
    const chunks = await Promise.all(
      chunked(steamFriends.map((f) => f.friendSteamId), STEAM_ID_CHUNK).map((ids) =>
        this.prisma.account.findMany({
          where: {
            provider: "steam",
            providerAccountId: { in: ids },
            userId: { not: userId },
          },
          select: { userId: true, providerAccountId: true },
        }),
      ),
    );
    const userBySteamId = new Map(chunks.flat().map((a) => [a.providerAccountId, a.userId]));
    const onQuestory = [...userBySteamId.values()];
    const [records, pairs] = await Promise.all([
      this.privacy.getMany(onQuestory),
      onQuestory.length
        ? this.prisma.userFriendship.findMany({
            where: { pairKey: { in: onQuestory.map((id) => pairKeyOf(userId, id)) } },
            select: { requesterId: true, addresseeId: true, status: true },
          })
        : [],
    ]);
    const taken = new Set(
      pairs
        .filter((p) => !(p.status === "withdrawn" || (p.status === "declined" && p.addresseeId === userId)))
        .map((p) => (p.requesterId === userId ? p.addresseeId : p.requesterId)),
    );
    const discoverable = steamFriends.filter((f) => {
      const id = userBySteamId.get(f.friendSteamId);
      return id != null && records.get(id)!.steamDiscoverable;
    });
    const open = discoverable
      .filter((f) => {
        const id = userBySteamId.get(f.friendSteamId)!;
        return records.get(id)!.allowRequests && !taken.has(id);
      })
      .slice(0, SUGGESTION_LIMIT);
    const common = await this.commonSteamGames(userId, open.map((f) => f.friendSteamId));
    return {
      items: open.map((f) => ({
        steamId: f.friendSteamId,
        name: f.personaName,
        avatarUrl: f.avatarUrl,
        commonGames: common.get(f.friendSteamId) ?? 0,
      })),
      steamLinked: true,
      otherSteamFriends: steamFriends.length - discoverable.length,
    };
  }

  private async commonSteamGames(userId: string, steamIds: string[]): Promise<Map<string, number>> {
    if (!steamIds.length) return new Map();
    const owned = await this.prisma.libraryEntry.findMany({
      where: { userId, hidden: false, game: { appId: { not: null } } },
      select: { game: { select: { appId: true } } },
    });
    const mine = new Set(owned.map((row) => row.game.appId));
    const cached = await this.prisma.friendLibraryCache.findMany({
      where: { ownerSteamId: { in: steamIds } },
      select: { ownerSteamId: true, gameAppId: true },
    });
    const out = new Map<string, number>();
    for (const row of cached) {
      if (mine.has(row.gameAppId)) out.set(row.ownerSteamId, (out.get(row.ownerSteamId) ?? 0) + 1);
    }
    return out;
  }

  private async common(
    userId: string,
    friendId: string,
    visible: Set<PrivacySection>,
  ): Promise<QuestoryFriend["common"]> {
    if (visible.has("games")) {
      const count = await this.prisma.game.count({
        where: {
          AND: [userId, friendId].map((id) => ({
            libraryEntries: { some: { userId: id, hidden: false } },
          })),
        },
      });
      if (count > 0) return { domain: "games", count };
    }
    if (visible.has("watch")) {
      const count = await this.prisma.title.count({
        where: { AND: [userId, friendId].map((id) => ({ watchEvents: { some: { userId: id } } })) },
      });
      if (count > 0) return { domain: "watch", count };
    }
    if (visible.has("music")) {
      const count = await this.prisma.artist.count({
        where: {
          AND: [userId, friendId].map((id) => ({
            tracks: { some: { listens: { some: { userId: id } } } },
          })),
        },
      });
      if (count > 0) return { domain: "music", count };
    }
    if (visible.has("read")) {
      const count = await this.prisma.readTitle.count({
        where: {
          AND: [userId, friendId].map((id) => ({ listStates: { some: { userId: id } } })),
        },
      });
      if (count > 0) return { domain: "read", count };
    }
    return null;
  }
}
