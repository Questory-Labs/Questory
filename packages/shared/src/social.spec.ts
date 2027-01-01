import { describe, expect, it } from "vitest";
import {
  formatFriendCode,
  FriendRecommendationCreateSchema,
  FriendRequestCreateSchema,
  normalizeFriendCode,
  SOCIAL_NOTE_MAX,
} from "./social";

describe("normalizeFriendCode", () => {
  it.each([
    ["7KM4X-Q2WRT"],
    ["7km4xq2wrt"],
    [" 7KM4X Q2WRT "],
    ["https://questory.example/u/7KM4XQ2WRT"],
    ["https://questory.example/u/7KM4XQ2WRT/?from=chat#top"],
  ])("reads %s", (input) => {
    expect(normalizeFriendCode(input)).toBe("7KM4XQ2WRT");
  });

  it("reads look-alike letters as digits", () => {
    expect(normalizeFriendCode("OIL4X-Q2WRT")).toBe("0114XQ2WRT");
  });

  it.each([[""], ["/"], ["7KM4X"], ["7KM4X-Q2WRT1"], ["7KM4X-Q2WR!"], ["UUUUU-UUUUU"]])(
    "rejects %j",
    (input) => {
      expect(normalizeFriendCode(input)).toBeNull();
    },
  );

  it("formats in two groups", () => {
    expect(formatFriendCode("7KM4XQ2WRT")).toBe("7KM4X-Q2WRT");
  });
});

describe("social request schemas", () => {
  it("takes a code or a steam id, never both", () => {
    expect(FriendRequestCreateSchema.safeParse({ code: "7KM4X-Q2WRT" }).success).toBe(true);
    expect(FriendRequestCreateSchema.safeParse({ steamId: "76561198000000000" }).success).toBe(true);
    expect(FriendRequestCreateSchema.safeParse({ steamId: "1 OR 1" }).success).toBe(false);
    expect(
      FriendRequestCreateSchema.safeParse({ code: "x", steamId: "76561198000000000" }).success,
    ).toBe(false);
  });

  it("caps the recommendation note", () => {
    const base = { friendId: "u2", domain: "games", ref: "g1" };
    expect(FriendRecommendationCreateSchema.parse(base).note).toBe("");
    expect(
      FriendRecommendationCreateSchema.safeParse({ ...base, note: "x".repeat(SOCIAL_NOTE_MAX + 1) })
        .success,
    ).toBe(false);
  });
});
