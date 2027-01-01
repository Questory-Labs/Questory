import { BadRequestException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { DisplayNameRepairService } from "../../src/admin/migrations/display-name-repair.service";
import { AuthService } from "../../src/auth/auth.service";
import { FamilyService } from "../../src/family/family.service";
import { UsersController } from "../../src/users/users.controller";
import { UsersService } from "../../src/users/users.service";

const setup = (steamId: string | null = null) => {
  const row = { id: "ada", personaName: "ada.private", countryCode: "IN", priceRegionLocked: true };
  const update = vi.fn(async ({ data }: any) => Object.assign(row, data));
  const prisma = { user: { findUnique: async () => ({ ...row }), update } };
  const syncLibraryPrices = vi.fn().mockResolvedValue(undefined);
  const users = new UsersService(
    prisma as any,
    { getSteamId: async () => steamId } as any,
    { syncLibraryPrices } as any,
  );
  const controller = new UsersController(users, {} as any);
  const patch = async (body: unknown) => controller.updateMe({ userId: "ada" }, body);
  return { patch, update, syncLibraryPrices };
};

const STEAM = { steamid: "765", personaname: "SteamAda", avatarfull: "https://a" };

describe("Steam and the display name", () => {
  const cases = [
    ["Player 4821", true],
    ["ada.private", true],
    ["765".padEnd(17, "0"), true],
    ["Ada", false],
  ] as const;

  it.each(cases)("linking Steam: %s is replaced: %s", async (personaName, replaced) => {
    const update = vi.fn(async ({ data }: any) => ({ id: "ada", personaName, ...data }));
    const existing = { id: "ada", email: "ada.private@example.com", personaName };
    const service = new AuthService(
      { user: { findUnique: async () => existing, update } } as any,
      { getPlayerSummaries: async () => [STEAM] } as any,
      {
        findByProviderAccount: async () => ({ userId: "ada" }),
        ensureSteamAccount: async () => undefined,
      } as any,
      {} as any,
    );
    const user = await service.linkSteamToUser("ada", "765");
    expect(user.personaName).toBe(replaced ? "SteamAda" : personaName);
  });

  it.each(cases)("opening the family page: %s is replaced: %s", async (personaName, replaced) => {
    const update = vi.fn(async (_args: any) => ({}));
    const linked = { id: "ada", email: "ada.private@example.com", personaName, avatarUrl: null };
    const family = new FamilyService(
      {
        user: { findUnique: async () => linked, update },
        familyMember: { update: async () => ({}) },
      } as any,
      { getPlayerSummaries: async () => [STEAM] } as any,
      ...([{}, {}, {}, {}, {}] as [any, any, any, any, any]),
    );
    await (family as any).refreshMemberProfiles("g", [
      { id: "m", steamId: "765", userId: "ada", personaName: "x", avatarUrl: null, role: "owner" },
    ]);
    expect(update).toHaveBeenCalledTimes(replaced ? 1 : 0);
  });
});

describe("email display names migration", () => {
  const make = () => {
    const rows = [
      { id: "1", email: "ada@example.com", personaName: "ada" },
      { id: "2", email: "bea@example.com", personaName: "Bea" },
    ];
    const findMany = vi.fn(async (_args: any) => rows);
    const updateMany = vi.fn(async (_args: any) => ({ count: 1 }));
    const repair = new DisplayNameRepairService({ user: { findMany, updateMany } } as any);
    return { repair, findMany, updateMany };
  };

  it("previews without writing", async () => {
    const { repair, updateMany } = make();
    expect(await repair.replaceEmailNames(false)).toEqual({ applied: false, scanned: 2, renamed: 1 });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("renames only email names, on password accounts without Steam", async () => {
    const { repair, findMany, updateMany } = make();
    expect(await repair.replaceEmailNames(true)).toEqual({ applied: true, scanned: 2, renamed: 1 });
    expect(findMany.mock.calls[0]![0].where).toMatchObject({
      passwordHash: { not: null },
      accounts: { none: { provider: "steam" } },
    });
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany.mock.calls[0]![0]).toEqual({
      where: { id: "1", personaName: "ada" },
      data: { personaName: expect.stringMatching(/^Player \d{4}$/) },
    });
  });
});

describe("changing the display name", () => {
  it("saves a trimmed name and leaves the price region alone", async () => {
    const { patch, update, syncLibraryPrices } = setup();
    const { user } = await patch({ personaName: "  Ada  " });
    expect(user).toMatchObject({ personaName: "Ada", countryCode: "IN", priceRegionLocked: true });
    expect(update.mock.calls[0]![0].data).toEqual({ personaName: "Ada" });
    expect(syncLibraryPrices).not.toHaveBeenCalled();
  });

  it("still saves the price region alone", async () => {
    const { patch, update, syncLibraryPrices } = setup("765");
    await patch({ countryCode: "US" });
    expect(update.mock.calls[0]![0].data).toEqual({ countryCode: "US", priceRegionLocked: true });
    expect(syncLibraryPrices).toHaveBeenCalledTimes(1);
  });

  it.each([{}, { personaName: "  " }, { personaName: "a".repeat(65) }, { personaName: "a\u202eb" }, { personaName: 5 }])(
    "rejects %j",
    async (body) => {
      const { patch, update } = setup();
      await expect(patch(body)).rejects.toBeInstanceOf(BadRequestException);
      expect(update).not.toHaveBeenCalled();
    },
  );

  it("works for accounts linked to Steam", async () => {
    const { user } = await setup("765").patch({ personaName: "Ada" });
    expect(user).toMatchObject({ personaName: "Ada", steamId: "765" });
  });
});
