import { beforeEach, describe, expect, it, vi } from "vitest";
import { CacheService } from "../../src/cache/cache.service";
import { FriendCodeService } from "../../src/social/friend-code.service";
import { FriendshipService } from "../../src/social/friendship.service";
import { FRIEND_REQUEST_LIMIT, PENDING_REQUEST_CAP } from "../../src/social/social.constants";
import { privacyFor } from "../support/privacy";
import { fakeFriendships } from "./fake-friendships";

const CODES: Record<string, string> = { ADAADAADA0: "ada", BEABEABEA0: "bea", CYCYCYCYC0: "cy" };
const ADA = "ADAAD-AADA0";
const BEA = "BEABE-ABEA0";
const CY = "CYCYC-YCYC0";

const setup = (privacy: Parameters<typeof privacyFor>[0] = {}) => {
  const friendships = fakeFriendships();
  const notify = vi.fn().mockResolvedValue({});
  const prisma = {
    userFriendship: friendships.table,
    friendCode: {
      findUnique: async ({ where }: any) => {
        const owner = CODES[where.code];
        return owner ? { user: friendships.user(owner) } : null;
      },
    },
    friendship: {
      findUnique: async ({ where }: any) =>
        where.userId_friendSteamId.friendSteamId === "70000" &&
        where.userId_friendSteamId.userId === "ada"
          ? { id: "steam-row" }
          : null,
    },
    account: { findUnique: async () => ({ userId: "bea" }) },
    user: { findUnique: async ({ where }: any) => friendships.user(where.id) },
  } as any;
  const cache = new CacheService();
  const access = privacyFor(privacy);
  const service = new FriendshipService(
    prisma,
    cache,
    access,
    new FriendCodeService(prisma, access, cache),
    { create: notify } as any,
  );
  return { service, rows: friendships.rows, notify };
};

describe("FriendshipService", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  it("sends a request by code and notifies the other person once", async () => {
    await expect(ctx.service.request("ada", { code: BEA })).resolves.toEqual({ status: "pending" });
    await expect(ctx.service.request("ada", { code: BEA })).resolves.toEqual({ status: "pending" });
    expect(ctx.rows).toHaveLength(1);
    expect(ctx.notify).toHaveBeenCalledTimes(1);
    expect(ctx.notify).toHaveBeenCalledWith("bea", expect.objectContaining({
      type: "friend-request",
      mail: { id: "friend-request", data: expect.objectContaining({ friendName: expect.any(String) }) },
    }));
  });

  it("rejects bad codes, unknown codes and your own code", async () => {
    await expect(ctx.service.request("ada", { code: "nope" })).rejects.toThrow(/10 letters/);
    await expect(ctx.service.request("ada", { code: "ZZZZZ-ZZZZZ" })).rejects.toThrow(/No one/);
    await expect(ctx.service.request("ada", { code: ADA })).rejects.toThrow(/your own code/);
    expect(ctx.rows).toHaveLength(0);
  });

  it("accepts when both people ask", async () => {
    await ctx.service.request("ada", { code: BEA });
    await expect(ctx.service.request("bea", { code: ADA })).resolves.toEqual({ status: "accepted" });
    expect(ctx.rows).toHaveLength(1);
    expect(ctx.notify).toHaveBeenLastCalledWith(
      "ada",
      expect.objectContaining({ type: "friend-accepted" }),
    );
  });

  it("only lets the person who was asked answer", async () => {
    await ctx.service.request("ada", { code: BEA });
    const id = ctx.rows[0]!.id;
    await expect(ctx.service.accept("ada", id)).rejects.toThrow("Request not found");
    await expect(ctx.service.accept("cy", id)).rejects.toThrow("Request not found");
    await expect(ctx.service.decline("ada", id)).rejects.toThrow("Request not found");
    await expect(ctx.service.cancel("bea", id)).rejects.toThrow("Request not found");
    await ctx.service.accept("bea", id);
    expect(ctx.rows[0]!.status).toBe("accepted");
    await expect(ctx.service.decline("bea", id)).rejects.toThrow("Request not found");
  });

  it("hides a decline from the sender and blocks resending, even after cancelling", async () => {
    await ctx.service.request("ada", { code: BEA });
    const id = ctx.rows[0]!.id;
    await ctx.service.decline("bea", id);
    expect((await ctx.service.requests("ada")).outgoing).toHaveLength(1);
    expect((await ctx.service.requests("bea")).incoming).toHaveLength(0);
    expect((await ctx.service.relationship("ada", BEA)).status).toBe("outgoing");
    await ctx.service.cancel("ada", id);
    expect((await ctx.service.requests("ada")).outgoing).toHaveLength(0);
    await expect(ctx.service.request("ada", { code: BEA })).resolves.toEqual({ status: "pending" });
    expect((await ctx.service.requests("bea")).incoming).toHaveLength(0);
    expect(ctx.notify).toHaveBeenCalledTimes(1);
  });

  it("lets the person who declined change their mind", async () => {
    await ctx.service.request("ada", { code: BEA });
    await ctx.service.decline("bea", ctx.rows[0]!.id);
    await expect(ctx.service.request("bea", { code: ADA })).resolves.toEqual({ status: "accepted" });
  });

  it("asks afresh when the declined sender had withdrawn", async () => {
    await ctx.service.request("ada", { code: BEA });
    await ctx.service.decline("bea", ctx.rows[0]!.id);
    await ctx.service.cancel("ada", ctx.rows[0]!.id);
    await expect(ctx.service.request("bea", { code: ADA })).resolves.toEqual({ status: "pending" });
    expect(ctx.rows[0]).toMatchObject({ requesterId: "bea", addresseeId: "ada", status: "pending" });
  });

  it("lets either side remove the friendship and nobody else", async () => {
    await ctx.service.request("ada", { code: BEA });
    await ctx.service.accept("bea", ctx.rows[0]!.id);
    await expect(ctx.service.remove("cy", "ada")).rejects.toThrow("Friend not found");
    await ctx.service.remove("ada", "bea");
    expect(ctx.rows).toHaveLength(0);
    await expect(ctx.service.requireFriend("ada", "bea")).rejects.toThrow("Friend not found");
  });

  it("refuses new requests when they are switched off but still lets that person add others", async () => {
    ctx = setup({ bea: { allowRequests: false } });
    await expect(ctx.service.request("ada", { code: BEA })).rejects.toThrow(/aren't taking/);
    await expect(ctx.service.request("bea", { code: ADA })).resolves.toEqual({ status: "pending" });
    await expect(ctx.service.request("ada", { code: BEA })).resolves.toEqual({ status: "accepted" });
  });

  it("only adds by Steam id from your own Steam friends who can be found", async () => {
    await expect(ctx.service.request("ada", { steamId: "70000" })).resolves.toEqual({
      status: "pending",
    });
    await expect(ctx.service.request("cy", { steamId: "70000" })).rejects.toThrow(/not found/);
    ctx = setup({ bea: { steamDiscoverable: false } });
    await expect(ctx.service.request("ada", { steamId: "70000" })).rejects.toThrow(/not found/);
  });

  it("settles simultaneous requests into one friendship", async () => {
    const results = await Promise.all([
      ctx.service.request("ada", { code: BEA }),
      ctx.service.request("bea", { code: ADA }),
    ]);
    expect(ctx.rows).toHaveLength(1);
    expect(results.map((r) => r.status)).toContain("accepted");
  });

  it("caps open requests and attempts per hour", async () => {
    for (let i = 0; i < PENDING_REQUEST_CAP; i += 1) {
      ctx.rows.push({
        id: `x${i}`,
        requesterId: "ada",
        addresseeId: `u${i}`,
        pairKey: `ada:u${i}`,
        status: "pending",
        source: "code",
        createdAt: new Date(),
        respondedAt: null,
      });
    }
    await expect(ctx.service.request("ada", { code: BEA })).rejects.toThrow(/open requests/);
    for (let i = 0; i < FRIEND_REQUEST_LIMIT.max; i += 1) {
      await ctx.service.request("cy", { code: CY }).catch(() => undefined);
    }
    await expect(ctx.service.request("cy", { code: BEA })).rejects.toThrow(/Too many/);
  });
});
