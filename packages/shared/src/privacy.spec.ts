import { describe, expect, it } from "vitest";
import { audienceAllows, PrivacyUpdateSchema } from "./privacy";

describe("audienceAllows", () => {
  it.each([
    ["private", "friend", false],
    ["private", "link", false],
    ["friends", "friend", true],
    ["friends", "link", false],
    ["link", "friend", true],
    ["link", "link", true],
  ] as const)("%s for a %s viewer is %s", (audience, viewer, expected) => {
    expect(audienceAllows(audience, viewer)).toBe(expected);
  });
});

describe("PrivacyUpdateSchema", () => {
  it("accepts partial changes", () => {
    expect(PrivacyUpdateSchema.safeParse({ audiences: { games: "link" } }).success).toBe(true);
    expect(PrivacyUpdateSchema.safeParse({ emailTypes: [] }).success).toBe(true);
  });

  it("rejects empty, unknown and invalid changes", () => {
    expect(PrivacyUpdateSchema.safeParse({}).success).toBe(false);
    expect(PrivacyUpdateSchema.safeParse({ cost: "link" }).success).toBe(false);
    expect(PrivacyUpdateSchema.safeParse({ audiences: { games: "public" } }).success).toBe(false);
    expect(PrivacyUpdateSchema.safeParse({ audiences: { cost: "link" } }).success).toBe(false);
    expect(PrivacyUpdateSchema.safeParse({ emailTypes: ["spam"] }).success).toBe(false);
  });
});
