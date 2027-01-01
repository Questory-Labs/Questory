import { describe, expect, it } from "vitest";
import {
  CatchUpResponseSchema,
  FriendCodeResponseSchema,
  FriendProfileSchema,
  FriendRelationshipSchema,
  FriendRequestListSchema,
  FriendSuggestionListSchema,
  PrivacySettingsSchema,
  ProfileCompareSchema,
  QuestoryFriendListSchema,
  SharedProfileSchema,
} from "@questorylabs/shared";
import { findDemoRoute } from "../../src/demo/demo.routes";

const get = (path: string): unknown => {
  const match = findDemoRoute("GET", path);
  if (!match) throw new Error(`No route for ${path}`);
  return match.route.respond({ exp: Date.now(), params: match.params, query: {}, body: undefined });
};

describe("people demo fixtures", () => {
  it.each([
    ["/privacy", PrivacySettingsSchema],
    ["/social/code", FriendCodeResponseSchema],
    ["/social/friends", QuestoryFriendListSchema],
    ["/social/requests", FriendRequestListSchema],
    ["/social/suggestions", FriendSuggestionListSchema],
    ["/social/friends/demo-friend-nova/profile", FriendProfileSchema],
    ["/social/friends/demo-friend-quill/compare", ProfileCompareSchema],
    ["/social/preview/link", SharedProfileSchema],
    ["/social/relationship/ABC", FriendRelationshipSchema],
    ["/social/catch-up", CatchUpResponseSchema],
  ])("%s matches its schema", (path, schema) => {
    const parsed = schema.safeParse(get(path));
    expect(parsed.error?.issues ?? []).toEqual([]);
  });

  it("fills every comparison with shared titles", () => {
    const { domains } = ProfileCompareSchema.parse(get("/social/friends/demo-friend-nova/compare"));
    for (const domain of domains) expect(domain.year.items.length).toBeGreaterThan(0);
  });
});
