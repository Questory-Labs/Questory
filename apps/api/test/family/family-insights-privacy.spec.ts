import { describe, expect, it, vi } from "vitest";
import { FamilyService } from "../../src/family/family.service";
import { privacyFor } from "../support/privacy";

const setup = (privacy: Parameters<typeof privacyFor>[0]) => {
  const wishlistQuery = vi.fn(async (_args: any) => []);
  const prisma = {
    wishlistItem: { findMany: wishlistQuery },
    friendship: { findMany: async () => [{ friendSteamId: "s2" }, { friendSteamId: "s3" }] },
  };
  const none = {} as any;
  const service = new FamilyService(
    prisma as any, none, none, none, none, none, privacyFor(privacy),
  );
  const member = (userId: string, steamId: string) => ({
    userId, steamId, personaName: userId, avatarUrl: null, role: "member", games: new Map(), libraryValue: 0,
  });
  const members = [member("ada", "s1"), member("bea", "s2"), member("cy", "s3")];
  vi.spyOn(service as any, "getOrCreate").mockResolvedValue({ id: "g", members });
  vi.spyOn(service as any, "requireViewer").mockResolvedValue({ id: "ada", steamId: "s1", countryCode: "US" });
  vi.spyOn(service as any, "loadMemberLibraries").mockResolvedValue(members);
  return { service, wishlistQuery };
};

const sharedWith = (query: ReturnType<typeof setup>["wishlistQuery"]) =>
  query.mock.calls.map(([args]) => args.where.userId?.in).find(Boolean);

describe("family wishlist insights privacy", () => {
  it("leaves out members who can't be found or keep their wishlist private", async () => {
    const open = setup({});
    await open.service.insights("ada");
    expect(sharedWith(open.wishlistQuery)).toEqual(["bea", "cy"]);
    const hidden = setup({ bea: { steamDiscoverable: false } });
    await hidden.service.insights("ada");
    expect(sharedWith(hidden.wishlistQuery)).toEqual(["cy"]);
    const closed = setup({ cy: { audiences: { wishlist: "private" } } });
    await closed.service.insights("ada");
    expect(sharedWith(closed.wishlistQuery)).toEqual(["bea"]);
  });
});
