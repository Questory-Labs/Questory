import type { Route } from "@playwright/test";
import { apiPathname } from "./helpers";

const NOOR = { userId: "noor", name: "Noor", avatarUrl: null };
const CODE = "7KM4XQ2WRT";

const PROFILE = {
  name: "Noor",
  avatarUrl: null,
  memberSince: "2025-03-01T00:00:00.000Z",
  activity: null,
  days: [],
  sections: [
    {
      domain: "games",
      period: "year",
      total: 36720,
      unit: "minutes",
      items: [
        {
          ref: "h2",
          name: "Hades II",
          imageUrl: null,
          value: 12480,
          unit: "minutes",
          rating: null,
          shared: true,
        },
      ],
    },
  ],
  wishlist: null,
};

const PRIVACY = {
  audiences: {
    games: "friends",
    music: "friends",
    watch: "friends",
    read: "friends",
    wishlist: "friends",
    activity: "friends",
  },
  steamDiscoverable: true,
  allowRequests: true,
  profileLinkEnabled: true,
  email: {
    address: "alice@example.com",
    unavailable: null,
    confirmed: false,
    error: null,
    types: [] as string[],
  },
};

export const createSocialMock = () => {
  const sent: unknown[] = [];
  let accepted = false;
  let privacy = structuredClone(PRIVACY);

  const respond = (method: string, path: string, body: Record<string, unknown>): unknown => {
    switch (`${method} ${path}`) {
      case "GET /v1/social/code":
        return { code: CODE, url: `http://127.0.0.1:3000/u/${CODE}`, linkEnabled: true };
      case "GET /v1/social/friends":
        return {
          items: accepted
            ? [{ user: NOOR, since: new Date().toISOString(), activity: null, common: null }]
            : [],
          total: accepted ? 1 : 0,
          page: 1,
          pageSize: 20,
        };
      case "GET /v1/social/requests":
        return {
          incoming: accepted
            ? []
            : [{ id: "q1", user: NOOR, source: "code", createdAt: new Date().toISOString() }],
          outgoing: [],
        };
      case "GET /v1/social/suggestions":
        return { items: [], steamLinked: false, otherSteamFriends: 0 };
      case "GET /v1/social/catch-up":
        return { since: new Date().toISOString(), recommendations: [], behind: [], away: [] };
      case "GET /v1/social/friends/noor/profile":
        return {
          ...PROFILE,
          userId: "noor",
          friendsSince: new Date().toISOString(),
          common: { playTogether: [], favorites: [], wishlist: [] },
        };
      case "GET /v1/social/friends/noor/compare":
        return { friend: NOOR, domains: [], friendLoves: [], youLove: [] };
      case "GET /v1/social/preview/friend":
      case "GET /v1/social/preview/link":
        return PROFILE;
      case "POST /v1/social/requests":
        sent.push(body);
        return { status: "pending" };
      case "POST /v1/social/requests/q1/accept":
        accepted = true;
        return { ok: true };
      case "GET /v1/users/price-regions":
      case "GET /v1/api-keys/public":
        return [];
      case "GET /v1/privacy":
        return privacy;
      case "PATCH /v1/privacy":
        privacy = {
          ...privacy,
          audiences: { ...privacy.audiences, ...(body.audiences as object | undefined) },
        };
        return privacy;
      default:
        return path.startsWith("/v1/social/") ? { ok: true } : undefined;
    }
  };

  const handle = async (url: string, route: Route): Promise<boolean> => {
    const request = route.request();
    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    const reply = respond(request.method(), apiPathname(url), body);
    if (reply === undefined) return false;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(reply),
    });
    return true;
  };

  return { handle, sent };
};
