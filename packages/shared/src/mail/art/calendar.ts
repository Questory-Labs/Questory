import { FESTIVALS, FestivalSchema, type Festival } from "../../festivals";
import { isSouthern } from "./countries";

export type FestivalView = { festivals: readonly Festival[]; country: string | null };

export type SceneId =
  | Festival
  | "rain"
  | "flowers"
  | "beach"
  | "storm"
  | "camp"
  | "leaves"
  | "bonfire"
  | "snowtown";

const FIXED: Record<number, Festival[]> = {
  1: ["newyear", "kites"],
  2: ["valentine"],
  10: ["halloween"],
  12: ["christmas"],
};

const MOVING: Partial<Record<Festival, string[]>> = {
  lunarnewyear: [
    "2026-02-17", "2027-02-07", "2028-01-26", "2029-02-13", "2030-02-02",
    "2031-01-23", "2032-02-11", "2033-01-31", "2034-02-19", "2035-02-08",
  ],
  holi: [
    "2026-03-04", "2027-03-22", "2028-03-11", "2029-03-01", "2030-03-20",
    "2031-03-09", "2032-03-27", "2033-03-16", "2034-03-05", "2035-03-24",
  ],
  eid: [
    "2026-03-20", "2026-05-27", "2027-03-09", "2027-05-16", "2028-02-26", "2028-05-05",
    "2029-02-14", "2029-04-24", "2030-02-04", "2030-04-13", "2031-01-24", "2031-04-02",
    "2032-01-14", "2032-03-22", "2033-01-03", "2033-03-12", "2033-12-23", "2034-03-01",
    "2034-12-12", "2035-02-19", "2035-12-01",
  ],
  easter: [
    "2026-04-05", "2027-03-28", "2028-04-16", "2029-04-01", "2030-04-21",
    "2031-04-13", "2032-03-28", "2033-04-17", "2034-04-09", "2035-03-25",
  ],
  moonfest: [
    "2026-09-25", "2027-09-15", "2028-10-03", "2029-09-22", "2030-09-12",
    "2031-10-01", "2032-09-19", "2033-09-08", "2034-09-27", "2035-09-16",
  ],
  diwali: [
    "2026-11-08", "2027-10-29", "2028-10-17", "2029-11-05", "2030-10-26",
    "2031-11-14", "2032-11-02", "2033-10-22", "2034-11-10", "2035-10-30",
  ],
};

const USUAL: Record<number, SceneId[]> = {
  1: ["snowtown"],
  2: ["kites", "flowers"],
  3: ["flowers"],
  4: ["rain", "flowers"],
  5: ["flowers"],
  6: ["beach"],
  7: ["storm", "beach"],
  8: ["camp"],
  9: ["leaves"],
  10: ["leaves"],
  11: ["bonfire", "leaves"],
  12: ["snowtown"],
};

export function festivalsIn(period: string): Festival[] {
  const month = Number(period.slice(5, 7));
  const moving = FESTIVALS.filter((id) => MOVING[id]?.some((date) => date.startsWith(period)));
  return [...(FIXED[month] ?? []), ...moving];
}

export function sceneChoices(period: string, view: FestivalView): SceneId[][] {
  const month = Number(period.slice(5, 7));
  const season = isSouthern(view.country) ? ((month + 5) % 12) + 1 : month;
  const shown = (id: SceneId) =>
    !FestivalSchema.safeParse(id).success || view.festivals.includes(id as Festival);
  return [festivalsIn(period).filter(shown), USUAL[season].filter(shown)];
}
