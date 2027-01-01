import { BadRequestException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../../src/prisma/prisma.service";
import { dailyActivity, recapMail } from "../../src/recap/recap-mail";
import { RecapController } from "../../src/recap/recap.controller";
import { loadFestivals, saveFestivals } from "../../src/recap/recap-settings";

const key = "recap.festivals.user:u1";

function makePrisma(countryCode: string | null, saved?: string) {
  const rows = new Map(saved === undefined ? [] : [[key, saved]]);
  return {
    rows,
    prisma: {
      user: { findUnique: async () => ({ countryCode }) },
      appConfig: {
        findUnique: async ({ where }: { where: { key: string } }) =>
          rows.has(where.key) ? { value: rows.get(where.key) } : null,
        upsert: async ({ create }: { create: { key: string; value: string } }) =>
          rows.set(create.key, create.value),
        deleteMany: async ({ where }: { where: { key: string } }) => rows.delete(where.key),
      },
    } as unknown as PrismaService,
  };
}

describe("recap festivals", () => {
  it("follows the country until the user picks", async () => {
    const { prisma } = makePrisma("EU");
    expect(await loadFestivals(prisma, "u1")).toMatchObject({
      country: "DE",
      festivalsFromCountry: true,
      festivals: ["newyear", "valentine", "easter", "halloween", "christmas"],
    });
    await saveFestivals(prisma, "u1", ["diwali", "diwali"]);
    expect(await loadFestivals(prisma, "u1")).toMatchObject({
      festivalsFromCountry: false,
      festivals: ["diwali"],
    });
    await saveFestivals(prisma, "u1", []);
    expect((await loadFestivals(prisma, "u1")).festivals).toEqual([]);
    await saveFestivals(prisma, "u1", null);
    expect((await loadFestivals(prisma, "u1")).festivalsFromCountry).toBe(true);
  });

  it("drops stored festivals it no longer knows", async () => {
    const { prisma } = makePrisma("IN", '["holi","gone"]');
    expect((await loadFestivals(prisma, "u1")).festivals).toEqual(["holi"]);
  });
});

describe("recap mail", () => {
  it("weighs each area evenly and ignores days outside the month", () => {
    const days = dailyActivity("2026-02", {
      music: { monthly: [{ month: "2026-02-01", count: 200 }, { month: "2026-02-02", count: 100 }] },
      read: { monthly: [{ month: "2026-02-02", count: 1 }, { month: "2026-02-31", count: 1 }] },
    } as never);
    expect(days).toHaveLength(28);
    expect(days.slice(0, 3)).toEqual([1, 1.5, 0]);
  });

  it("picks units that fit the numbers", () => {
    const mail = recapMail(
      "u1",
      "2026-02",
      {
        games: { totalMinutes: 45, topGames: [{ name: "Hades" }] },
        watch: { totalWatches: 1, movieWatches: 1, showWatches: 0, topTitles: [] },
        read: { chaptersLogged: 0, uniqueTitles: 2, topTitles: [] },
      } as never,
      { festivals: [], country: null },
    );
    expect(mail.data).toMatchObject({
      stats: [
        { domain: "games", value: 45, unit: "minutes", top: "Hades" },
        { domain: "watch", value: 1, unit: "film", top: null },
        { domain: "read", value: 2, unit: "titles", top: null },
      ],
    });
  });
});

describe("PUT /recap/settings", () => {
  const setUserSetting = vi.fn();
  const controller = new RecapController({ setUserSetting } as never, {} as never);
  const req = { userId: "u1" } as never;
  beforeEach(() => void setUserSetting.mockReset());

  it("passes valid updates through and rejects the rest", () => {
    controller.putSettings(req, { monthly: true });
    controller.putSettings(req, { festivals: ["holi"] });
    expect(setUserSetting.mock.calls).toEqual([
      ["u1", { monthly: true }],
      ["u1", { festivals: ["holi"] }],
    ]);
    for (const body of [null, {}, { monthly: "yes" }, { festivals: ["nope"] }]) {
      expect(() => controller.putSettings(req, body)).toThrow(BadRequestException);
    }
  });
});
