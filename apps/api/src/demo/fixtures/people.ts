import {
  PRIVACY_SECTIONS,
  SOCIAL_DOMAINS,
  type AwaySummary,
  type CatchUpItem,
  type CatchUpResponse,
  type FriendCodeResponse,
  type FriendProfile,
  type FriendRequestList,
  type FriendSuggestionList,
  type PrivacySettings,
  type ProfileCompare,
  type ProfileSection,
  type QuestoryFriend,
  type QuestoryFriendList,
  type SharedProfile,
  type SocialActivity,
  type SocialDomain,
  type SocialItem,
  type SocialWishlistItem,
} from "@questorylabs/shared";
import { publicWebUrl } from "../../notifications/delivery/notification-delivery.constants";
import { SOCIAL_FRIENDS_PAGE_SIZE } from "../../social/social.constants";
import type { DemoRequestContext, DemoRoute } from "../demo.types";
import { demoUser } from "../demo-user";
import { daysAgo } from "./helpers";
import {
  demoDays,
  findPerson,
  gameItem,
  PEOPLE,
  VIEWER,
  watchItem,
  type DemoPerson,
} from "./people-data";
import { FRIEND_LIBRARIES, MOSS, pageOf, queryPage, queryPageSize, viewerOwns } from "./social-data";

const DEMO_CODE = "DEM0QVEST5";
const TOP_ITEMS = 3;
const PLAY_TOGETHER = [548430, 413150, 105600];
const HADES = 1145360;
const STARDEW = 413150;

const UNITS = { games: "minutes", music: "plays", watch: "minutes", read: "chapters" } as const;

const code = (): FriendCodeResponse => ({
  code: DEMO_CODE,
  url: `${publicWebUrl()}/u/${DEMO_CODE}`,
  linkEnabled: true,
});

const activityOf = (person: DemoPerson): SocialActivity =>
  person === PEOPLE[0]
    ? {
        domain: "games",
        live: true,
        name: gameItem(STARDEW, 0).name,
        imageUrl: gameItem(STARDEW, 0).imageUrl,
        at: daysAgo(0),
      }
    : {
        domain: "watch",
        live: false,
        name: watchItem("severance", 0).name,
        imageUrl: null,
        at: daysAgo(1),
      };

const commonGames = (person: DemoPerson): number => {
  const mine = new Set(VIEWER.top.games.map((item) => item.ref));
  return person.top.games.filter((item) => mine.has(item.ref)).length;
};

const friends = (ctx: DemoRequestContext): QuestoryFriendList => {
  const page = queryPage(ctx.query.page);
  const pageSize = queryPageSize(ctx.query.pageSize, SOCIAL_FRIENDS_PAGE_SIZE);
  const items = PEOPLE.map(
    (person): QuestoryFriend => ({
      user: person.user,
      since: daysAgo(person.sinceDays),
      activity: activityOf(person),
      common: { domain: "games", count: commonGames(person) },
    }),
  );
  return { items: pageOf(items, page, pageSize), total: items.length, page, pageSize };
};

const requests = (): FriendRequestList => ({
  incoming: [
    {
      id: "demo-request-juniper",
      user: { userId: "demo-juniper", name: "Juniper Vale", avatarUrl: null },
      source: "code",
      createdAt: daysAgo(0.2),
    },
  ],
  outgoing: [],
});

const suggestions = (): FriendSuggestionList => ({
  items: [
    {
      steamId: MOSS!.steamId,
      name: MOSS!.personaName,
      avatarUrl: null,
      commonGames: [...(FRIEND_LIBRARIES.get(MOSS!.steamId)?.keys() ?? [])].filter(viewerOwns)
        .length,
    },
  ],
  steamLinked: true,
  otherSteamFriends: 0,
});

const sections = (person: DemoPerson, viewer: DemoPerson | null): ProfileSection[] =>
  SOCIAL_DOMAINS.map((domain) => {
    const shared = new Set(viewer?.top[domain].map((item) => item.ref));
    return {
      domain,
      period: "year",
      total: person.totals[domain],
      unit: UNITS[domain],
      items: person.top[domain]
        .slice(0, TOP_ITEMS)
        .map((item) => ({ ...item, shared: shared.has(item.ref) })),
    };
  });

const wishlistOf = (person: DemoPerson, viewer: DemoPerson | null): SocialWishlistItem[] =>
  person.wishlist.map((appId) => {
    const { ref, name, imageUrl } = gameItem(appId, 0);
    return {
      ref,
      name,
      imageUrl,
      discountPercent: appId === 1091500 ? 40 : null,
      shared: viewer?.wishlist.includes(appId) ?? false,
    };
  });

const shared = (person: DemoPerson, viewer: DemoPerson | null): SharedProfile => {
  const wishlist = wishlistOf(person, viewer);
  return {
    name: person.user.name,
    avatarUrl: null,
    memberSince: daysAgo(400),
    activity: person === VIEWER ? null : activityOf(person),
    days: demoDays(person.user.userId),
    sections: sections(person, viewer),
    wishlist: { total: wishlist.length, items: wishlist.slice(0, TOP_ITEMS) },
  };
};

const profile = (ctx: DemoRequestContext): FriendProfile => {
  const person = findPerson(ctx.params.friendId);
  const favorites = SOCIAL_DOMAINS.flatMap((domain) =>
    person.top[domain]
      .filter((item) => VIEWER.top[domain].some((own) => own.ref === item.ref))
      .slice(0, 1)
      .map(({ ref, name, imageUrl }) => ({ domain, ref, name, imageUrl })),
  );
  const owned = new Set(person.top.games.map((item) => item.ref));
  return {
    ...shared(person, VIEWER),
    userId: person.user.userId,
    friendsSince: daysAgo(person.sinceDays),
    common: {
      playTogether: PLAY_TOGETHER.map((appId) => gameItem(appId, 0))
        .filter((item) => owned.has(item.ref))
        .map(({ ref, name, imageUrl }) => ({ domain: "games", ref, name, imageUrl })),
      favorites: favorites.slice(0, TOP_ITEMS),
      wishlist: wishlistOf(person, VIEWER).filter((item) => item.shared),
    },
  };
};

const comparePeriod = (domain: SocialDomain, person: DemoPerson, scale: number) => ({
  total: {
    you: Math.round(VIEWER.totals[domain] * scale),
    friend: Math.round(person.totals[domain] * scale),
  },
  items: person.top[domain].flatMap((item) => {
    const own = VIEWER.top[domain].find((row) => row.ref === item.ref);
    if (!own) return [];
    const { ref, name, imageUrl, unit } = item;
    return [{ ref, name, imageUrl, unit, you: own.value, friend: item.value }];
  }).slice(0, TOP_ITEMS),
});

const untried = (from: DemoPerson, by: DemoPerson) =>
  SOCIAL_DOMAINS.flatMap((domain) =>
    from.top[domain]
      .filter((item: SocialItem) => !by.top[domain].some((own) => own.ref === item.ref))
      .slice(0, 1)
      .map((item) => ({ ...item, domain })),
  );

const compare = (ctx: DemoRequestContext): ProfileCompare => {
  const person = findPerson(ctx.params.friendId);
  return {
    friend: person.user,
    domains: SOCIAL_DOMAINS.map((domain) => ({
      domain,
      unit: UNITS[domain],
      year: comparePeriod(domain, person, 1),
      all: comparePeriod(domain, person, 2.4),
    })),
    friendLoves: untried(person, VIEWER),
    youLove: untried(VIEWER, person),
  };
};

const behind = (): CatchUpItem[] => {
  const [nova, quill] = PEOPLE as [DemoPerson, DemoPerson];
  const severance = watchItem("severance", 14);
  const hades = gameItem(HADES, 0);
  return [
    {
      domain: "watch",
      ref: severance.ref,
      name: severance.name,
      imageUrl: null,
      unit: "episodes",
      you: 14,
      total: 19,
      minutesBehind: 150,
      friends: [
        { user: quill.user, value: 17 },
        { user: nova.user, value: 19 },
      ],
    },
    {
      domain: "games",
      ref: hades.ref,
      name: hades.name,
      imageUrl: hades.imageUrl,
      unit: "achievements",
      you: 32,
      total: 49,
      minutesBehind: null,
      friends: [{ user: nova.user, value: 41 }],
    },
  ];
};

const away = (): AwaySummary[] => {
  const [nova, quill] = PEOPLE as [DemoPerson, DemoPerson];
  const fact = (domain: SocialDomain, { name, imageUrl, unit }: SocialItem, value: number) => ({
    domain,
    name,
    imageUrl,
    value,
    unit,
  });
  return [
    {
      user: nova.user,
      facts: [
        fact("games", gameItem(HADES, 0), 1260),
        fact("watch", watchItem("perfect-blue", 0), 81),
      ],
    },
    { user: quill.user, facts: [fact("watch", watchItem("severance", 0), 3)] },
  ];
};

const catchUp = (): CatchUpResponse => {
  const nova = PEOPLE[0]!;
  const { ref, name, imageUrl } = watchItem("perfect-blue", 0);
  return {
    since: daysAgo(4),
    recommendations: [
      {
        id: "demo-recommendation",
        from: nova.user,
        domain: "watch",
        ref,
        name,
        imageUrl,
        note: "Watch this one with the lights off.",
        createdAt: daysAgo(1),
      },
    ],
    behind: behind(),
    away: away(),
  };
};

const privacy = (ctx: DemoRequestContext): PrivacySettings => ({
  audiences: Object.fromEntries(
    PRIVACY_SECTIONS.map((section) => [section, "friends"]),
  ) as PrivacySettings["audiences"],
  steamDiscoverable: true,
  allowRequests: true,
  profileLinkEnabled: true,
  email: {
    address: demoUser(ctx.exp).email ?? null,
    unavailable: "no-address",
    confirmed: false,
    error: null,
    types: [],
  },
});

export const peopleRoutes: DemoRoute[] = [
  { method: "GET", pattern: "/privacy", respond: privacy },
  { method: "GET", pattern: "/social/code", respond: code },
  { method: "GET", pattern: "/social/friends", respond: friends },
  { method: "GET", pattern: "/social/requests", respond: requests },
  { method: "GET", pattern: "/social/suggestions", respond: suggestions },
  { method: "GET", pattern: "/social/friends/:friendId/profile", respond: profile },
  { method: "GET", pattern: "/social/friends/:friendId/compare", respond: compare },
  {
    method: "GET",
    pattern: "/social/preview/:viewer",
    respond: () => ({ ...shared(VIEWER, null), name: VIEWER.user.name }),
  },
  {
    method: "GET",
    pattern: "/social/relationship/:code",
    respond: () => ({ status: "none", requestId: null, friendId: null, allowsRequests: true }),
  },
  { method: "GET", pattern: "/social/catch-up", respond: catchUp },
];
