import type {
  CatchUpResponse,
  FriendProfile,
  PrivacySettings,
  ProfileCompare,
  SocialUser,
} from "@questorylabs/shared";

export const noor: SocialUser = { userId: "noor", name: "Noor", avatarUrl: null };
export const saanvi: SocialUser = { userId: "saanvi", name: "Saanvi", avatarUrl: null };

export const friendProfile: FriendProfile = {
  userId: "noor",
  name: "Noor",
  avatarUrl: null,
  memberSince: "2025-03-01T00:00:00.000Z",
  friendsSince: "2026-03-01T00:00:00.000Z",
  activity: { domain: "games", live: true, name: "Hades II", imageUrl: null, at: "2027-01-01T00:00:00.000Z" },
  days: [],
  sections: [
    {
      domain: "games",
      period: "year",
      total: 36_720,
      unit: "minutes",
      items: [
        { ref: "h2", name: "Hades II", imageUrl: null, value: 12_480, unit: "minutes", rating: null, shared: true },
      ],
    },
  ],
  wishlist: {
    total: 1,
    items: [{ ref: "silk", name: "Silksong", imageUrl: null, discountPercent: 40, shared: false }],
  },
  common: {
    playTogether: [{ ref: "drg", name: "Deep Rock Galactic", imageUrl: null, domain: "games" }],
    favorites: [],
    wishlist: [],
  },
};

export const profileCompare: ProfileCompare = {
  friend: noor,
  domains: [
    {
      domain: "games",
      unit: "minutes",
      year: {
        total: { you: 29_160, friend: 36_720 },
        items: [{ ref: "h2", name: "Hades II", imageUrl: null, unit: "minutes", you: 5_460, friend: 12_480 }],
      },
      all: { total: { you: 128_400, friend: 112_200 }, items: [] },
    },
  ],
  friendLoves: [
    { domain: "watch", ref: "pd", name: "Perfect Days", imageUrl: null, value: 124, unit: "minutes", rating: 9 },
  ],
  youLove: [
    { domain: "games", ref: "ow", name: "Outer Wilds", imageUrl: null, value: 7_080, unit: "minutes", rating: null },
    { domain: "games", ref: "tunic", name: "Tunic", imageUrl: null, value: 1_200, unit: "minutes", rating: null },
  ],
};

export const catchUp: CatchUpResponse = {
  since: "2026-12-29T10:00:00.000Z",
  recommendations: [
    {
      id: "r1",
      from: saanvi,
      domain: "music",
      ref: "mitski",
      name: "Mitski",
      imageUrl: null,
      note: "Start with the last album",
      createdAt: "2026-12-30T10:00:00.000Z",
    },
  ],
  behind: [
    {
      domain: "watch",
      ref: "sev",
      name: "Severance",
      imageUrl: null,
      unit: "episodes",
      you: 14,
      total: 19,
      minutesBehind: 150,
      friends: [
        { user: saanvi, value: 17 },
        { user: noor, value: 19 },
      ],
    },
  ],
  away: [
    {
      user: noor,
      facts: [
        { domain: "games", name: "Hades II", imageUrl: null, value: 1_260, unit: "minutes" },
        { domain: "watch", name: "Perfect Days", imageUrl: null, value: 124, unit: "minutes" },
      ],
    },
  ],
};

export const privacySettings: PrivacySettings = {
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
    address: "aria@example.com",
    unavailable: null,
    confirmed: false,
    error: null,
    types: [],
  },
};
