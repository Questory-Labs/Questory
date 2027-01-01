import { z } from "zod";

export const FRIEND_CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const FRIEND_CODE_LENGTH = 10;
const FRIEND_CODE_GROUP = 5;
const FRIEND_CODE_RE = new RegExp(`^[${FRIEND_CODE_ALPHABET}]{${FRIEND_CODE_LENGTH}}$`);
const FRIEND_INPUT_MAX = 300;

export const normalizeFriendCode = (input: string): string | null => {
  const last = input
    .trim()
    .slice(0, FRIEND_INPUT_MAX)
    .split(/[?#]/)[0]!
    .split("/")
    .filter(Boolean)
    .pop();
  if (!last) return null;
  const code = last
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  return FRIEND_CODE_RE.test(code) ? code : null;
};

export const formatFriendCode = (code: string): string =>
  `${code.slice(0, FRIEND_CODE_GROUP)}-${code.slice(FRIEND_CODE_GROUP)}`;

export const SOCIAL_DOMAINS = ["games", "music", "watch", "read"] as const;
export const SocialDomainSchema = z.enum(SOCIAL_DOMAINS);
export type SocialDomain = z.infer<typeof SocialDomainSchema>;

export const SOCIAL_NOTE_MAX = 200;

export const SocialUserSchema = z.object({
  userId: z.string(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
});
export type SocialUser = z.infer<typeof SocialUserSchema>;

export const FriendCodeResponseSchema = z.object({
  code: z.string(),
  url: z.string(),
  linkEnabled: z.boolean(),
});
export type FriendCodeResponse = z.infer<typeof FriendCodeResponseSchema>;

export const SocialActivitySchema = z.object({
  domain: SocialDomainSchema,
  live: z.boolean(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  at: z.string(),
});
export type SocialActivity = z.infer<typeof SocialActivitySchema>;

export const QuestoryFriendSchema = z.object({
  user: SocialUserSchema,
  since: z.string(),
  activity: SocialActivitySchema.nullable(),
  common: z.object({ domain: SocialDomainSchema, count: z.number().int() }).nullable(),
});
export type QuestoryFriend = z.infer<typeof QuestoryFriendSchema>;

export const QuestoryFriendListSchema = z.object({
  items: z.array(QuestoryFriendSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type QuestoryFriendList = z.infer<typeof QuestoryFriendListSchema>;

export const FRIEND_REQUEST_SOURCES = ["code", "steam"] as const;
export const FriendRequestSourceSchema = z.enum(FRIEND_REQUEST_SOURCES);

export const FriendRequestSchema = z.object({
  id: z.string(),
  user: SocialUserSchema,
  source: FriendRequestSourceSchema,
  createdAt: z.string(),
});
export type FriendRequest = z.infer<typeof FriendRequestSchema>;

export const FriendRequestListSchema = z.object({
  incoming: z.array(FriendRequestSchema),
  outgoing: z.array(FriendRequestSchema),
});
export type FriendRequestList = z.infer<typeof FriendRequestListSchema>;

export const FriendSuggestionSchema = z.object({
  steamId: z.string(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  commonGames: z.number().int(),
});
export type FriendSuggestion = z.infer<typeof FriendSuggestionSchema>;

export const FriendSuggestionListSchema = z.object({
  items: z.array(FriendSuggestionSchema),
  steamLinked: z.boolean(),
  otherSteamFriends: z.number().int(),
});
export type FriendSuggestionList = z.infer<typeof FriendSuggestionListSchema>;

export const FriendRequestCreateSchema = z.union([
  z.object({ code: z.string().trim().min(1).max(FRIEND_INPUT_MAX) }).strict(),
  z.object({ steamId: z.string().regex(/^\d{5,20}$/) }).strict(),
]);
export type FriendRequestCreate = z.infer<typeof FriendRequestCreateSchema>;

export const FriendRequestResultSchema = z.object({
  status: z.enum(["pending", "accepted"]),
});
export type FriendRequestResult = z.infer<typeof FriendRequestResultSchema>;

export const FriendRelationshipSchema = z.object({
  status: z.enum(["self", "none", "outgoing", "incoming", "friends"]),
  requestId: z.string().nullable(),
  friendId: z.string().nullable(),
  allowsRequests: z.boolean(),
});
export type FriendRelationship = z.infer<typeof FriendRelationshipSchema>;

export const SOCIAL_UNITS = ["minutes", "plays", "episodes", "chapters"] as const;
export const SocialUnitSchema = z.enum(SOCIAL_UNITS);
export type SocialUnit = z.infer<typeof SocialUnitSchema>;

export const SocialItemSchema = z.object({
  ref: z.string(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  value: z.number(),
  unit: SocialUnitSchema,
  rating: z.number().nullable(),
});
export type SocialItem = z.infer<typeof SocialItemSchema>;

export const SocialPeriodSchema = z.enum(["year", "all"]);
export type SocialPeriod = z.infer<typeof SocialPeriodSchema>;

export const ProfileSectionSchema = z.object({
  domain: SocialDomainSchema,
  period: SocialPeriodSchema,
  total: z.number(),
  unit: SocialUnitSchema,
  items: z.array(SocialItemSchema.extend({ shared: z.boolean() })),
});
export type ProfileSection = z.infer<typeof ProfileSectionSchema>;

export const SocialWishlistItemSchema = z.object({
  ref: z.string(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  discountPercent: z.number().nullable(),
  shared: z.boolean(),
});
export type SocialWishlistItem = z.infer<typeof SocialWishlistItemSchema>;

export const ProfileDaySchema = z.object({
  date: z.string(),
  domain: SocialDomainSchema,
  level: z.number().int().min(1).max(4),
});
export type ProfileDay = z.infer<typeof ProfileDaySchema>;

export const SharedProfileSchema = z.object({
  name: z.string(),
  avatarUrl: z.string().nullable(),
  memberSince: z.string(),
  activity: SocialActivitySchema.nullable(),
  days: z.array(ProfileDaySchema),
  sections: z.array(ProfileSectionSchema),
  wishlist: z
    .object({ total: z.number().int(), items: z.array(SocialWishlistItemSchema) })
    .nullable(),
});
export type SharedProfile = z.infer<typeof SharedProfileSchema>;

const CommonItemSchema = SocialItemSchema.pick({ ref: true, name: true, imageUrl: true }).extend({
  domain: SocialDomainSchema,
});

export const FriendProfileSchema = SharedProfileSchema.extend({
  userId: z.string(),
  friendsSince: z.string(),
  common: z.object({
    playTogether: z.array(CommonItemSchema),
    favorites: z.array(CommonItemSchema),
    wishlist: z.array(SocialWishlistItemSchema),
  }),
});
export type FriendProfile = z.infer<typeof FriendProfileSchema>;

const ComparePairSchema = z.object({ you: z.number(), friend: z.number() });

export const CompareItemSchema = ComparePairSchema.extend({
  ref: z.string(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  unit: SocialUnitSchema,
});
export type CompareItem = z.infer<typeof CompareItemSchema>;

const ComparePeriodSchema = z.object({
  total: ComparePairSchema,
  items: z.array(CompareItemSchema),
});

export const CompareDomainSchema = z.object({
  domain: SocialDomainSchema,
  unit: SocialUnitSchema,
  year: ComparePeriodSchema,
  all: ComparePeriodSchema,
});
export type CompareDomain = z.infer<typeof CompareDomainSchema>;

export const UntriedItemSchema = SocialItemSchema.extend({ domain: SocialDomainSchema });
export type UntriedItem = z.infer<typeof UntriedItemSchema>;

export const ProfileCompareSchema = z.object({
  friend: SocialUserSchema,
  domains: z.array(CompareDomainSchema),
  friendLoves: z.array(UntriedItemSchema),
  youLove: z.array(UntriedItemSchema),
});
export type ProfileCompare = z.infer<typeof ProfileCompareSchema>;

export const CatchUpItemSchema = z.object({
  domain: SocialDomainSchema,
  ref: z.string(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  unit: z.enum(["episodes", "achievements", "chapters"]),
  you: z.number().int(),
  total: z.number().int().nullable(),
  minutesBehind: z.number().int().nullable(),
  friends: z.array(z.object({ user: SocialUserSchema, value: z.number().int() })),
});
export type CatchUpItem = z.infer<typeof CatchUpItemSchema>;

export const AwayFactSchema = z.object({
  domain: SocialDomainSchema,
  name: z.string(),
  imageUrl: z.string().nullable(),
  value: z.number(),
  unit: SocialUnitSchema,
});
export type AwayFact = z.infer<typeof AwayFactSchema>;

export const AwaySummarySchema = z.object({
  user: SocialUserSchema,
  facts: z.array(AwayFactSchema),
});
export type AwaySummary = z.infer<typeof AwaySummarySchema>;

export const FriendRecommendationSchema = z.object({
  id: z.string(),
  from: SocialUserSchema,
  domain: SocialDomainSchema,
  ref: z.string(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  note: z.string(),
  createdAt: z.string(),
});
export type FriendRecommendation = z.infer<typeof FriendRecommendationSchema>;

export const CatchUpResponseSchema = z.object({
  since: z.string(),
  recommendations: z.array(FriendRecommendationSchema),
  behind: z.array(CatchUpItemSchema),
  away: z.array(AwaySummarySchema),
});
export type CatchUpResponse = z.infer<typeof CatchUpResponseSchema>;

export const CatchUpRefSchema = z
  .object({ domain: SocialDomainSchema, ref: z.string().min(1).max(64) })
  .strict();
export type CatchUpRef = z.infer<typeof CatchUpRefSchema>;

export const FriendRecommendationCreateSchema = z
  .object({
    friendId: z.string().min(1).max(64),
    domain: SocialDomainSchema,
    ref: z.string().min(1).max(64),
    note: z.string().trim().max(SOCIAL_NOTE_MAX).optional().default(""),
  })
  .strict();
export type FriendRecommendationCreate = z.input<typeof FriendRecommendationCreateSchema>;

export const SocialOkSchema = z.object({ ok: z.literal(true) });
export type SocialOk = z.infer<typeof SocialOkSchema>;
