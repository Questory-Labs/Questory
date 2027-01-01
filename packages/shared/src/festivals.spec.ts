import { describe, expect, it } from "vitest";
import { FESTIVALS, festivalsForCountry, RecapSettingsUpdateSchema } from "./festivals";

describe("festivalsForCountry", () => {
  it("picks festivals by country, ignoring case", () => {
    expect(festivalsForCountry("in")).toEqual([
      "newyear",
      "kites",
      "valentine",
      "holi",
      "eid",
      "diwali",
      "christmas",
    ]);
    expect(festivalsForCountry("SA")).toEqual(["newyear", "eid"]);
    expect(festivalsForCountry("CN")).toContain("moonfest");
  });

  it("uses the common list for other countries and everything without one", () => {
    expect(festivalsForCountry("US")).toEqual([
      "newyear",
      "valentine",
      "easter",
      "halloween",
      "christmas",
    ]);
    expect(festivalsForCountry("US")).toEqual(festivalsForCountry("PT"));
    expect(festivalsForCountry(null)).toEqual([...FESTIVALS]);
  });
});

describe("RecapSettingsUpdateSchema", () => {
  it("accepts either field, a reset, and nothing unknown", () => {
    const ok = (value: unknown) => RecapSettingsUpdateSchema.safeParse(value).success;
    expect(ok({ monthly: false })).toBe(true);
    expect(ok({ festivals: [] })).toBe(true);
    expect(ok({ festivals: null })).toBe(true);
    expect(ok({})).toBe(false);
    expect(ok({ monthly: "yes" })).toBe(false);
    expect(ok({ festivals: ["nope"] })).toBe(false);
  });
});
