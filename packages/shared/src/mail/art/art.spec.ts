import { describe, expect, it } from "vitest";
import { FESTIVALS, festivalsForCountry } from "../../festivals";
import { festivalsIn } from "./calendar";
import { friendGiftArt, friendsArt, goalArt, letterArt, recapScene, sceneArt, syncStoppedArt } from "./index";
import { SCENE_IDS } from "./recap";

const seeds = Array.from({ length: 40 }, (_, i) => `seed-${i}`);
const view = (country: string | null) => ({ country, festivals: festivalsForCountry(country) });
const scenes = (period: string, country: string | null) =>
  new Set(seeds.map((seed) => recapScene(period, seed, view(country))));

describe("generated art", () => {
  const artists: [string, (seed: string) => string][] = [
    ...SCENE_IDS.map((id) => [id, (seed: string) => sceneArt(id, seed)] as [string, (seed: string) => string]),
    ["gift", (seed) => friendGiftArt(seed, "x")],
    ["friends", (seed) => friendsArt(seed, "other")],
    ["goal", (seed) => goalArt(seed, seed)],
    ["sync", syncStoppedArt],
    ["letter", letterArt],
  ];

  it.each(artists)("%s is valid, repeatable and varies by seed", (_, draw) => {
    const all = seeds.map(draw);
    for (const svg of all) {
      expect(svg).toMatch(/^<svg [^>]+>(<path [^<>]+\/>)+<\/svg>$/);
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    }
    expect(draw("seed-0")).toBe(all[0]);
    expect(new Set(all).size).toBe(seeds.length);
  });

  it("keeps a friend's character the same whatever they hold", () => {
    const color = (svg: string) => /stroke="(#\w+)" stroke-width="30"/.exec(svg)?.[1];
    expect(new Set(seeds.map((seed) => color(friendGiftArt("noor", seed)))).size).toBe(1);
  });
});

describe("recap scenes", () => {
  it("knows when moving festivals fall", () => {
    expect(festivalsIn("2026-11")).toEqual(["diwali"]);
    expect(festivalsIn("2027-10")).toEqual(["halloween", "diwali"]);
    expect(festivalsIn("2027-03")).toEqual(["holi", "eid", "easter"]);
    expect(festivalsIn("2040-04")).toEqual([]);
  });

  it("follows the country", () => {
    expect(scenes("2026-11", "IN")).toContain("diwali");
    expect(scenes("2026-11", "US")).toEqual(new Set(["bonfire", "leaves"]));
    expect(scenes("2027-02", "CN")).toContain("lunarnewyear");
    expect(scenes("2027-02", "US")).not.toContain("kites");
  });

  it("leans towards festivals without showing them every time", () => {
    const many = Array.from({ length: 500 }, (_, i) => recapScene("2026-12", `p${i}`, view("US")));
    const share = many.filter((id) => id === "christmas").length / many.length;
    expect(share).toBeGreaterThan(0.72);
    expect(share).toBeLessThan(0.88);
  });

  it("flips the seasons south of the equator", () => {
    const quiet = (country: string) => recapScene("2027-07", "p", { country, festivals: [] });
    expect(quiet("AU")).toBe("snowtown");
    expect(["storm", "beach"]).toContain(quiet("US"));
  });

  it("always has something to draw with every festival off", () => {
    for (let month = 1; month <= 12; month++) {
      const scene = recapScene(`2027-${String(month).padStart(2, "0")}`, "p", { country: null, festivals: [] });
      expect(SCENE_IDS).toContain(scene);
      expect(FESTIVALS).not.toContain(scene);
    }
  });
});
