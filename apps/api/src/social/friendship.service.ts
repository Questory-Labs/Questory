import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  normalizeFriendCode,
  type FriendRelationship,
  type FriendRequestCreate,
  type FriendRequestList,
  type FriendRequestResult,
  type SocialOk,
} from "@questorylabs/shared";
import { CacheService } from "../cache/cache.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { PrivacyService } from "../privacy/privacy.service";
import { FriendCodeService } from "./friend-code.service";
import {
  FRIEND_REQUEST_LIMIT,
  PENDING_REQUEST_CAP,
  REQUEST_LIST_LIMIT,
  REQUEST_NOTIFY_LOCK_SECONDS,
} from "./social.constants";
import {
  assertSocialBudget,
  isUniqueViolation,
  pairKeyOf,
  SOCIAL_USER_SELECT,
  toSocialUser,
} from "./social.util";

const OK: SocialOk = { ok: true };
const SENDER_SEES_PENDING = ["pending", "declined"];
const CONNECT_ATTEMPTS = 3;
type Source = "code" | "steam";

@Injectable()
export class FriendshipService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly privacy: PrivacyService,
    private readonly codes: FriendCodeService,
    private readonly notifications: NotificationsService,
  ) {}

  async requests(userId: string): Promise<FriendRequestList> {
    const [incoming, outgoing] = await Promise.all([
      this.prisma.userFriendship.findMany({
        where: { addresseeId: userId, status: "pending" },
        include: { requester: { select: SOCIAL_USER_SELECT } },
        orderBy: { createdAt: "desc" },
        take: REQUEST_LIST_LIMIT,
      }),
      this.prisma.userFriendship.findMany({
        where: { requesterId: userId, status: { in: SENDER_SEES_PENDING } },
        include: { addressee: { select: SOCIAL_USER_SELECT } },
        orderBy: { createdAt: "desc" },
        take: REQUEST_LIST_LIMIT,
      }),
    ]);
    const toRequest = (
      row: { id: string; source: string; createdAt: Date },
      user: Parameters<typeof toSocialUser>[0],
    ) => ({
      id: row.id,
      user: toSocialUser(user),
      source: row.source === "steam" ? ("steam" as const) : ("code" as const),
      createdAt: row.createdAt.toISOString(),
    });
    return {
      incoming: incoming.map((row) => toRequest(row, row.requester)),
      outgoing: outgoing.map((row) => toRequest(row, row.addressee)),
    };
  }

  async relationship(userId: string, code: string): Promise<FriendRelationship> {
    const owner = await this.codes.findOwner(code);
    if (!owner) throw new NotFoundException("No one has that code");
    if (owner.id === userId) {
      return { status: "self", requestId: null, friendId: null, allowsRequests: false };
    }
    const [row, privacy] = await Promise.all([
      this.findPair(userId, owner.id),
      this.privacy.get(owner.id),
    ]);
    const mine = row?.requesterId === userId;
    const status = !row
      ? "none"
      : row.status === "accepted"
        ? "friends"
        : mine && SENDER_SEES_PENDING.includes(row.status)
          ? "outgoing"
          : !mine && row.status === "pending"
            ? "incoming"
            : "none";
    return {
      status,
      requestId: status === "outgoing" || status === "incoming" ? row!.id : null,
      friendId: status === "friends" ? owner.id : null,
      allowsRequests: privacy.allowRequests,
    };
  }

  async request(userId: string, input: FriendRequestCreate): Promise<FriendRequestResult> {
    await assertSocialBudget(this.cache, `request:${userId}`, FRIEND_REQUEST_LIMIT);
    if ("steamId" in input) {
      return this.connect(userId, await this.findBySteamId(userId, input.steamId), "steam");
    }
    if (!normalizeFriendCode(input.code)) {
      throw new BadRequestException("Codes have 10 letters and numbers.");
    }
    const owner = await this.codes.findOwner(input.code);
    if (!owner) throw new NotFoundException("No one has that code. It may have been replaced.");
    if (owner.id === userId) throw new BadRequestException("That's your own code.");
    return this.connect(userId, owner.id, "code");
  }

  async accept(userId: string, id: string): Promise<SocialOk> {
    const row = await this.prisma.userFriendship.findFirst({
      where: { id, addresseeId: userId, status: "pending" },
    });
    if (!row || !(await this.markAccepted(row))) throw new NotFoundException("Request not found");
    return OK;
  }

  async decline(userId: string, id: string): Promise<SocialOk> {
    const result = await this.prisma.userFriendship.updateMany({
      where: { id, addresseeId: userId, status: "pending" },
      data: { status: "declined", respondedAt: new Date() },
    });
    if (result.count === 0) throw new NotFoundException("Request not found");
    return OK;
  }

  async cancel(userId: string, id: string): Promise<SocialOk> {
    const removed = await this.prisma.userFriendship.deleteMany({
      where: { id, requesterId: userId, status: "pending" },
    });
    if (removed.count > 0) return OK;
    const withdrawn = await this.prisma.userFriendship.updateMany({
      where: { id, requesterId: userId, status: "declined" },
      data: { status: "withdrawn" },
    });
    if (withdrawn.count === 0) throw new NotFoundException("Request not found");
    return OK;
  }

  async remove(userId: string, friendId: string): Promise<SocialOk> {
    const result = await this.prisma.userFriendship.deleteMany({
      where: { pairKey: pairKeyOf(userId, friendId), status: "accepted" },
    });
    if (result.count === 0) throw new NotFoundException("Friend not found");
    return OK;
  }

  async acceptedIds(userId: string, take: number): Promise<string[]> {
    const rows = await this.prisma.userFriendship.findMany({
      where: { status: "accepted", OR: [{ requesterId: userId }, { addresseeId: userId }] },
      select: { requesterId: true, addresseeId: true },
      orderBy: { respondedAt: "desc" },
      take,
    });
    return rows.map((row) => (row.requesterId === userId ? row.addresseeId : row.requesterId));
  }

  async requireFriend(userId: string, friendId: string) {
    const row = await this.findPair(userId, friendId);
    if (row?.status !== "accepted") throw new NotFoundException("Friend not found");
    return { since: row.respondedAt ?? row.createdAt };
  }

  private findPair(a: string, b: string) {
    return this.prisma.userFriendship.findUnique({ where: { pairKey: pairKeyOf(a, b) } });
  }

  private async findBySteamId(userId: string, steamId: string): Promise<string> {
    const [friendship, account] = await Promise.all([
      this.prisma.friendship.findUnique({
        where: { userId_friendSteamId: { userId, friendSteamId: steamId } },
        select: { id: true },
      }),
      this.prisma.account.findUnique({
        where: { provider_providerAccountId: { provider: "steam", providerAccountId: steamId } },
        select: { userId: true },
      }),
    ]);
    const targetId = friendship ? account?.userId : undefined;
    if (!targetId || targetId === userId || !(await this.privacy.get(targetId)).steamDiscoverable) {
      throw new NotFoundException("Steam friend not found on Questory");
    }
    return targetId;
  }

  private async connect(
    userId: string,
    otherId: string,
    source: Source,
  ): Promise<FriendRequestResult> {
    for (let attempt = 0; attempt < CONNECT_ATTEMPTS; attempt += 1) {
      const result = await this.tryConnect(userId, otherId, source);
      if (result) return { status: result };
    }
    throw new ConflictException("That request just changed. Try again.");
  }

  private async tryConnect(
    userId: string,
    otherId: string,
    source: Source,
  ): Promise<FriendRequestResult["status"] | null> {
    const row = await this.findPair(userId, otherId);
    const mine = row?.requesterId === userId;
    if (row?.status === "accepted") return "accepted";
    if (mine && SENDER_SEES_PENDING.includes(row!.status)) return "pending";
    if (row && !mine && row.status !== "withdrawn") {
      return (await this.markAccepted(row)) ? "accepted" : null;
    }
    await this.assertMayRequest(userId, otherId);
    if (row && mine) {
      const result = await this.prisma.userFriendship.updateMany({
        where: { id: row.id, status: "withdrawn", requesterId: userId },
        data: { status: "declined", createdAt: new Date() },
      });
      return result.count > 0 ? "pending" : null;
    }
    const fresh = {
      requesterId: userId,
      addresseeId: otherId,
      status: "pending",
      source,
      createdAt: new Date(),
      respondedAt: null,
    };
    if (row) {
      const result = await this.prisma.userFriendship.updateMany({
        where: { id: row.id, status: "withdrawn", requesterId: otherId },
        data: fresh,
      });
      if (result.count === 0) return null;
    } else {
      try {
        await this.prisma.userFriendship.create({
          data: { ...fresh, pairKey: pairKeyOf(userId, otherId) },
        });
      } catch (err) {
        if (isUniqueViolation(err)) return null;
        throw err;
      }
    }
    await this.notifyRequest(userId, otherId);
    return "pending";
  }

  private async assertMayRequest(userId: string, otherId: string): Promise<void> {
    if (!(await this.privacy.get(otherId)).allowRequests) {
      throw new ForbiddenException("They aren't taking friend requests right now.");
    }
    const waiting = await this.prisma.userFriendship.count({
      where: { requesterId: userId, status: { in: SENDER_SEES_PENDING } },
    });
    if (waiting >= PENDING_REQUEST_CAP) {
      throw new BadRequestException(
        `You have ${PENDING_REQUEST_CAP} open requests. Cancel one first.`,
      );
    }
  }

  private async markAccepted(row: {
    id: string;
    requesterId: string;
    addresseeId: string;
  }): Promise<boolean> {
    const result = await this.prisma.userFriendship.updateMany({
      where: {
        id: row.id,
        addresseeId: row.addresseeId,
        status: { in: ["pending", "declined"] },
      },
      data: { status: "accepted", respondedAt: new Date() },
    });
    if (result.count === 0) return false;
    const friendName = await this.nameOf(row.addresseeId);
    await this.notifications.create(row.requesterId, {
      type: "friend-accepted",
      title: `${friendName} accepted your friend request`,
      body: "You can see each other's profiles now.",
      href: `/friends/profile/${row.addresseeId}`,
      mail: {
        id: "friend-accepted",
        data: { friendId: row.addresseeId, friendName, person: row.requesterId },
      },
    });
    return true;
  }

  private async notifyRequest(userId: string, otherId: string): Promise<void> {
    const key = `social:request-notice:${userId}:${otherId}`;
    if (!(await this.cache.acquireLock(key, REQUEST_NOTIFY_LOCK_SECONDS))) return;
    const friendName = await this.nameOf(userId);
    await this.notifications.create(otherId, {
      type: "friend-request",
      title: `${friendName} wants to be friends`,
      body: "Accept to see each other's profiles.",
      href: "/friends",
      mail: { id: "friend-request", data: { friendId: userId, friendName } },
    });
  }

  private async nameOf(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { personaName: true },
    });
    return user?.personaName ?? "Someone";
  }
}
