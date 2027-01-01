import { z } from "zod";
export * from "./rewind";
export * from "./profile-archive";
export * from "./media-trending";
export * from "./weekly-digest";
export * from "./goals";
export * from "./notifications";
export * from "./festivals";
export * from "./privacy";
export * from "./social";
export * from "./public-api";
export * from "./backlog";


/** URI version segment for Nest apps (api / music / watch). */
export const API_VERSION = "1";
export const API_PREFIX = `/v${API_VERSION}`;

/**
 * Prepend `/v1` unless the path is already versioned (`/vN/...`)
 * or matches a VERSION_NEUTRAL prefix (`/auth`, `/health`, …).
 */
export function withApiVersion(
  path: string,
  neutralPrefixes: readonly string[] = [],
): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (/^\/v\d+(\/|$)/.test(normalized)) return normalized;
  for (const prefix of neutralPrefixes) {
    const p = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
    if (normalized === p || normalized.startsWith(`${p}/`)) {
      return normalized;
    }
  }
  return `${API_PREFIX}${normalized}`;
}

export const StoreSchema = z.enum(["steam", "epic", "gog"]);
export type Store = z.infer<typeof StoreSchema>;

export const UserSchema = z.object({
  id: z.string(),
  /** From Account(provider=steam); null for non-Steam identities. */
  steamId: z.string().nullable(),
  email: z.string().nullable().optional(),
  isAdmin: z.boolean().optional(),
  hasPassword: z.boolean().optional(),
  personaName: z.string(),
  avatarUrl: z.string().nullable(),
  profileUrl: z.string().nullable(),
  countryCode: z.string().nullable().optional(),
  currency: z.string().optional(),
  priceRegionLocked: z.boolean().optional(),
  createdAt: z.string().optional(),
  isDemo: z.boolean().optional(),
  sessionExpiresAt: z.string().optional(),
});
export type User = z.infer<typeof UserSchema>;

export const MeResponseSchema = z.object({
  user: UserSchema.nullable(),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const AuthChallengeKindSchema = z.enum(["register", "login"]);
export type AuthChallengeKind = z.infer<typeof AuthChallengeKindSchema>;

export const AuthCredentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(128),
  challengeId: z.string().min(1).max(128),
  challengeToken: z.string().min(1).max(512),
  website: z.string().max(200).optional().default(""),
  company: z.string().max(200).optional().default(""),
  username: z.string().max(200).optional().default(""),
});
export type AuthCredentialsInput = z.infer<typeof AuthCredentialsSchema>;

export const AuthRegisterSchema = AuthCredentialsSchema.extend({
  confirmPassword: z.string().min(10).max(128).optional(),
}).refine(
  (v) => v.confirmPassword === undefined || v.confirmPassword === v.password,
  { message: "Passwords do not match", path: ["confirmPassword"] },
);
export type AuthRegisterInput = z.infer<typeof AuthRegisterSchema>;

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: AuthCredentialsSchema.shape.password,
});
export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>;

export const DISPLAY_NAME_MAX = 64;

export const UserUpdateSchema = z.object({
  personaName: z
    .string()
    .trim()
    .min(1, "Enter a name")
    .max(DISPLAY_NAME_MAX)
    .regex(/^[^\p{Cc}\u202a-\u202e\u2066-\u2069]+$/u, "That name has characters we can't show")
    .optional(),
  countryCode: z.string().nullable().optional(),
});
export type UserUpdate = z.infer<typeof UserUpdateSchema>;

export const DELETE_ACCOUNT_CONFIRMATION = "DELETE";

export const DeleteAccountSchema = z.object({
  confirm: z.literal(DELETE_ACCOUNT_CONFIRMATION),
});
export type DeleteAccountInput = z.infer<typeof DeleteAccountSchema>;

export const AuthErrorBodySchema = z.object({
  statusCode: z.number().optional(),
  message: z.union([z.string(), z.array(z.string())]).optional(),
  attemptsLeft: z.number().int().nonnegative().optional(),
  retryAfterSec: z.number().int().nonnegative().optional(),
  requestId: z.string().optional(),
});
export type AuthErrorBody = z.infer<typeof AuthErrorBodySchema>;

export const ApiKeyTypeSchema = z.enum(["music_ingest", "watch_webhook"]);
export type ApiKeyType = z.infer<typeof ApiKeyTypeSchema>;

export const ApiKeyMetaSchema = z.object({
  id: z.string(),
  type: ApiKeyTypeSchema,
  tokenPrefix: z.string(),
  label: z.string().nullable().optional(),
  createdAt: z.union([z.string(), z.date()]),
  lastUsedAt: z.union([z.string(), z.date()]).nullable().optional(),
});
export type ApiKeyMeta = z.infer<typeof ApiKeyMetaSchema>;

export const StoreAccountStatusSchema = z.object({
  store: StoreSchema,
  connected: z.boolean(),
  /** Live account sync is only enabled for Steam today. */
  syncEnabled: z.boolean().optional(),
  status: z.enum(["connected", "coming_later"]).optional(),
  displayName: z.string().nullable().optional(),
  externalUserId: z.string().nullable().optional(),
  lastSyncedAt: z.string().nullable().optional(),
});
export type StoreAccountStatus = z.infer<typeof StoreAccountStatusSchema>;

export const GameStoreListingSchema = z.object({
  id: z.string(),
  store: StoreSchema,
  externalId: z.string(),
  headerImage: z.string().nullable().optional(),
  storeUrl: z.string().nullable().optional(),
  isFree: z.boolean().optional(),
  currentPrice: z.number().nullable().optional(),
  lowestPrice: z.number().nullable().optional(),
  priceCurrency: z.string().nullable().optional(),
});
export type GameStoreListing = z.infer<typeof GameStoreListingSchema>;

export const LibraryOwnershipSchema = z.object({
  store: StoreSchema,
  playtimeForever: z.number(),
  lastPlayedAt: z.string().nullable().optional(),
  pricePaid: z.number().nullable().optional(),
  isFamilyShared: z.boolean().optional(),
  listing: GameStoreListingSchema.nullable().optional(),
});
export type LibraryOwnership = z.infer<typeof LibraryOwnershipSchema>;

export const GameSchema = z.object({
  id: z.string(),
  appId: z.number().nullable(),
  name: z.string(),
  headerImage: z.string().nullable(),
  releaseDate: z.string().nullable().optional(),
  genres: z.array(z.string()),
  categories: z.array(z.string()),
  tags: z.array(z.string()),
  developers: z.array(z.string()),
  publishers: z.array(z.string()),
  reviewScore: z.number().nullable().optional(),
  isFree: z.boolean().optional(),
  currentPrice: z.number().nullable().optional(),
  lowestPrice: z.number().nullable().optional(),
  deckStatus: z.string().nullable().optional(),
  controllers: z.array(z.string()).optional(),
  multiplayerCaps: z.array(z.string()).optional(),
  stores: z.array(StoreSchema).optional(),
  listings: z.array(GameStoreListingSchema).optional(),
});
export type Game = z.infer<typeof GameSchema>;

export const LibraryEntrySchema = z.object({
  id: z.string(),
  playtimeForever: z.number(),
  playtime2Weeks: z.number().nullable().optional(),
  lastPlayedAt: z.string().nullable().optional(),
  pricePaid: z.number().nullable().optional(),
  purchasedAt: z.string().nullable().optional(),
  isFamilyShared: z.boolean().optional(),
  hidden: z.boolean().optional(),
  stores: z.array(StoreSchema).optional(),
  ownerships: z.array(LibraryOwnershipSchema).optional(),
  achievementUnlocked: z.number().nullable().optional(),
  achievementTotal: z.number().nullable().optional(),
  achievementPct: z.number().nullable().optional(),
  userStatus: z.enum(["playing", "backlog", "finished", "dropped", "shelved"]).nullable().optional(),
  userStatusAt: z.string().nullable().optional(),
  valueAmount: z.number().nullable().optional(),
  costPerHour: z.number().nullable().optional(),
  game: GameSchema,
});
export type LibraryEntry = z.infer<typeof LibraryEntrySchema>;

export const LibraryUserStatusSchema = z.enum([
  "playing",
  "backlog",
  "finished",
  "dropped",
  "shelved",
]);
export type LibraryUserStatus = z.infer<typeof LibraryUserStatusSchema>;

export const LibraryStatusFilterSchema = z.enum([
  "playing",
  "backlog",
  "finished",
  "dropped",
  "shelved",
  "neverPlayed",
]);
export type LibraryStatusFilter = z.infer<typeof LibraryStatusFilterSchema>;

export const LibrarySortSchema = z.enum([
  "lastPlayed",
  "hours",
  "valuePerHour",
  "name",
]);
export type LibrarySort = z.infer<typeof LibrarySortSchema>;

export const LibraryStatusUpdateSchema = z.object({
  status: LibraryUserStatusSchema.nullable(),
});
export type LibraryStatusUpdate = z.infer<typeof LibraryStatusUpdateSchema>;

export const LibraryFacetsSchema = z.object({
  all: z.number(),
  neverPlayed: z.number(),
  playing: z.number(),
  backlog: z.number(),
  shelved: z.number(),
  finished: z.number(),
  dropped: z.number(),
});
export type LibraryFacets = z.infer<typeof LibraryFacetsSchema>;

export const LibraryListResponseSchema = z.object({
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  currency: z.string().optional(),
  facets: LibraryFacetsSchema.optional(),
  items: z.array(LibraryEntrySchema),
});
export type LibraryListResponse = z.infer<typeof LibraryListResponseSchema>;

export const DashboardStatsSchema = z.object({
  librarySize: z.number(),
  totalPlaytimeHours: z.number(),
  unplayedCount: z.number(),
  wishlistCount: z.number(),
  activeFriends: z.number(),
  nearCompletionCount: z.number(),
  currentSalesCount: z.number(),
  costPerHour: z.number().nullable().optional(),
  lifetimeAtCurrent: z.number().nullable().optional(),
  currency: z.string().optional(),
  recentlyPlayed: z.array(
    z.object({
      appId: z.number(),
      name: z.string(),
      headerImage: z.string().nullable(),
      playtimeForever: z.number(),
      lastPlayedAt: z.string().nullable(),
    }),
  ),
  syncStatus: z
    .object({
      status: z.enum(["pending", "running", "completed", "failed"]),
      type: z.string().optional(),
      error: z.string().nullable().optional(),
      finishedAt: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  timePlayed: z
    .object({
      todaySecs: z.number(),
      weekSecs: z.number(),
      monthSecs: z.number(),
      priorWeekSecs: z.number(),
      weekHourlySecs: z.array(z.number()),
    })
    .optional(),
  needsYou: z
    .object({
      total: z.number(),
      failedSyncs: z.number(),
      unmatchedSessions: z.number(),
      unreadNotifications: z.number(),
    })
    .optional(),
  syncedSources: z.number().optional(),
  monthSpend: z
    .object({ amount: z.number(), currency: z.string() })
    .nullable()
    .optional(),
});
export type DashboardStats = z.infer<typeof DashboardStatsSchema>;

export const WishlistItemSchema = z.object({
  id: z.string(),
  store: StoreSchema,
  externalId: z.string(),
  appId: z.number().nullable().optional(),
  gameId: z.string().nullable().optional(),
  name: z.string(),
  headerImage: z.string().nullable(),
  priority: z.number(),
  dateAdded: z.string().nullable(),
  targetPrice: z.number().nullable(),
  currentPrice: z.number().nullable(),
  lowestPrice: z.number().nullable(),
  shouldBuyScore: z.number().nullable(),
  genres: z.array(z.string()),
  discountPercent: z.number().nullable().optional(),
  regularPrice: z.number().nullable().optional(),
  bestPrice: z.number().nullable().optional(),
  bestStore: StoreSchema.nullable().optional(),
  reasons: z.array(z.string()).optional(),
});
export type WishlistItem = z.infer<typeof WishlistItemSchema>;

export {
  CostLibraryMixSchema,
  CostPlaytimeBucketSchema,
  CostRoiPageSchema,
  CostRoiRowSchema,
  CostRoiSortSchema,
  CostRoiValueFilterSchema,
  CostSummarySchema,
  type CostLibraryMix,
  type CostPlaytimeBucket,
  type CostRoiPage,
  type CostRoiRow,
  type CostRoiSort,
  type CostRoiValueFilter,
  type CostSummary,
} from "./cost";

export const FriendSchema = z.object({
  steamId: z.string(),
  personaName: z.string(),
  avatarUrl: z.string().nullable(),
  friendUserId: z.string().nullable().optional(),
  libraryCached: z.boolean().optional(),
  personaState: z.number().int().nullable().optional(),
  currentAppId: z.number().int().nullable().optional(),
  currentGameName: z.string().nullable().optional(),
  lastLogoffAt: z.string().nullable().optional(),
  presenceSyncedAt: z.string().nullable().optional(),
});
export type Friend = z.infer<typeof FriendSchema>;

export const FriendCompareSchema = z.object({
  friend: FriendSchema,
  commonGames: z.number(),
  uniqueToYou: z.number(),
  uniqueToFriend: z.number(),
  yourPlaytimeHours: z.number(),
  friendPlaytimeHours: z.number(),
  favoriteGenresYou: z.array(z.string()),
  favoriteGenresFriend: z.array(z.string()),
  mutualWishlist: z.number(),
  libraryValueYou: z.number(),
  libraryValueFriend: z.number(),
  challengeGames: z.array(
    z.object({
      appId: z.number(),
      name: z.string(),
      headerImage: z.string().nullable(),
    }),
  ),
  commonGameList: z.array(
    z.object({
      appId: z.number(),
      name: z.string(),
      headerImage: z.string().nullable(),
      yourPlaytimeMinutes: z.number().optional(),
      friendPlaytimeMinutes: z.number().optional(),
    }),
  ),
  meta: z
    .object({
      friendLibraryCached: z.boolean(),
      friendLibraryTruncated: z.boolean(),
      gamesPerFriendLimit: z.number(),
    })
    .optional(),
});
export type FriendCompare = z.infer<typeof FriendCompareSchema>;

export const MultiplayerPlanSortSchema = z.enum([
  "popularity",
  "trending",
  "release",
  "review",
  "name",
  "playedTogether",
]);
export type MultiplayerPlanSort = z.infer<typeof MultiplayerPlanSortSchema>;

export const MultiplayerPlanRequestSchema = z.object({
  friendSteamIds: z.array(z.string()).default([]),
  minPlayers: z.number().int().min(1).max(16).default(2),
  maxPlayers: z.number().int().min(1).max(16).default(8),
  minYear: z.number().int().min(1970).max(2100).default(2000),
  maxYear: z.number().int().min(1970).max(2100).default(new Date().getFullYear()),
  mode: z.enum(["local_coop", "online_coop", "pvp", "crossplay"]).optional(),
  genre: z.string().optional(),
  sortBy: MultiplayerPlanSortSchema.default("popularity"),
  suggested: z.boolean().optional().default(false),
  /** When true, only games owned by you and every selected friend. */
  strictLibraryMatching: z.boolean().optional().default(false),
  controller: z.boolean().optional(),
  steamDeck: z.boolean().optional(),
});
export type MultiplayerPlanRequest = z.infer<typeof MultiplayerPlanRequestSchema>;

export const MultiplayerPlanGameSchema = z.object({
  appId: z.number(),
  name: z.string(),
  headerImage: z.string().nullable(),
  genres: z.array(z.string()),
  categories: z.array(z.string()),
  deckStatus: z.string().nullable().optional(),
  yourPlaytimeMinutes: z.number().optional(),
  releaseYear: z.number().nullable(),
  reviewScore: z.number().nullable(),
  minPlayers: z.number().nullable(),
  maxPlayers: z.number().nullable(),
  /** Distinct party/lobby maxes for MAX:3/5/8 chips */
  playerMaxes: z.array(z.number()).nullable().optional(),
  playerCountSource: z.enum(["igdb", "steam_tag"]).nullable().optional(),
  isSuggested: z.boolean(),
  ownedByYou: z.boolean(),
  ownedByFriends: z.array(z.string()),
  missingFriends: z.array(z.string()),
  ownership: z.enum(["shared", "partial", "unowned"]),
  currentPrice: z.number().nullable().optional(),
  currency: z.string().optional(),
});
export type MultiplayerPlanGame = z.infer<typeof MultiplayerPlanGameSchema>;

export const MultiplayerPlanResponseSchema = z.object({
  minPlayers: z.number(),
  maxPlayers: z.number(),
  minYear: z.number(),
  maxYear: z.number(),
  sortBy: MultiplayerPlanSortSchema,
  friendCount: z.number(),
  games: z.array(MultiplayerPlanGameSchema),
});
export type MultiplayerPlanResponse = z.infer<typeof MultiplayerPlanResponseSchema>;

export const CollectionSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(["auto", "custom"]),
  ruleKey: z.string().nullable(),
  gameCount: z.number(),
  description: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
  updatedAt: z.string().optional(),
  covers: z.array(z.string()).optional(),
});
export type Collection = z.infer<typeof CollectionSchema>;

export const CollectionColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a #rrggbb hex value");

export const TasteClusterPreviewSchema = z.object({
  available: z.boolean(),
  clusters: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      gameCount: z.number(),
      saved: z.boolean(),
    }),
  ),
});
export type TasteClusterPreview = z.infer<typeof TasteClusterPreviewSchema>;

export const TasteClusterSaveSchema = z.object({
  clusterId: z.string().trim().min(1).max(64),
});
export type TasteClusterSave = z.infer<typeof TasteClusterSaveSchema>;

/** Steam Family Sharing-style cap: owner plus five others. */
export const FAMILY_MEMBER_LIMIT = 6;

export const FamilyMemberSummarySchema = z.object({
  steamId: z.string(),
  personaName: z.string(),
  avatarUrl: z.string().nullable().optional(),
  role: z.string().optional(),
  isMe: z.boolean().optional(),
  librarySize: z.number(),
  /** Games this member owns that at least one other family member also owns. */
  sharedCount: z.number().optional(),
  /** Games only this member owns in the group. */
  uniqueCount: z.number().optional(),
  /** Library value: recorded pricePaid when set, else current store price. */
  trackedSpend: z.number().optional(),
  /** Viewer's wishlist titles this member does not own. */
  wishlistGaps: z.number().optional(),
  playtimeHours: z.number().optional(),
  unusedCount: z.number().optional(),
});
export type FamilyMemberSummary = z.infer<typeof FamilyMemberSummarySchema>;

export const FamilyInsightsSchema = z.object({
  memberCount: z.number(),
  totalUniqueGames: z.number(),
  overlapCount: z.number(),
  duplicatePurchases: z.number(),
  familyValue: z.number(),
  currency: z.string().optional(),
  meSteamId: z.string().optional(),
  suggestedPurchaser: z
    .object({
      steamId: z.string(),
      personaName: z.string(),
      reason: z.string(),
    })
    .nullable(),
  members: z.array(FamilyMemberSummarySchema),
  conflicts: z.array(
    z.object({
      appId: z.number(),
      name: z.string(),
      owners: z.array(z.string()),
    }),
  ),
  shareableNow: z
    .array(
      z.object({
        appId: z.number(),
        name: z.string(),
        headerImage: z.string().nullable(),
        direction: z.enum(["toYou", "fromYou"]),
        ownerSteamId: z.string(),
        ownerName: z.string(),
        wantedBySteamId: z.string(),
        wantedByName: z.string(),
      }),
    )
    .optional(),
  wishlistGaps: z
    .array(
      z.object({
        appId: z.number(),
        name: z.string(),
        headerImage: z.string().nullable(),
        currentPrice: z.number().nullable(),
        wantedBy: z.array(z.string()),
      }),
    )
    .optional(),
  linkedMemberCount: z.number().optional(),
});
export type FamilyInsights = z.infer<typeof FamilyInsightsSchema>;

export const FamilyLibraryItemSchema = z.object({
  appId: z.number(),
  name: z.string(),
  headerImage: z.string().nullable(),
  ownerCount: z.number(),
  owners: z.array(
    z.object({
      steamId: z.string(),
      personaName: z.string(),
      avatarUrl: z.string().nullable(),
      isMe: z.boolean(),
    }),
  ),
  familyPlaytimeHours: z.number(),
  currentPrice: z.number().nullable(),
  lowestPrice: z.number().nullable(),
});
export type FamilyLibraryItem = z.infer<typeof FamilyLibraryItemSchema>;

export const FamilyLibrarySchema = z.object({
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  meSteamId: z.string(),
  members: z.array(FamilyMemberSummarySchema),
  items: z.array(FamilyLibraryItemSchema),
});
export type FamilyLibrary = z.infer<typeof FamilyLibrarySchema>;

const GameOwnerSchema = z.object({
  steamId: z.string(),
  personaName: z.string(),
  avatarUrl: z.string().nullable(),
  playtimeForever: z.number(),
  playtimeHours: z.number(),
});

export const OnlinePlayersSchema = z.object({
  current: z.number().nullable(),
  peak24h: z.number().nullable(),
  peakAllTime: z.number().nullable(),
  history: z.array(
    z.object({
      date: z.string(),
      players: z.number(),
    }),
  ),
});
export type OnlinePlayers = z.infer<typeof OnlinePlayersSchema>;

export const GameDetailSchema = z.object({
  appId: z.number(),
  name: z.string(),
  headerImage: z.string().nullable(),
  genres: z.array(z.string()),
  categories: z.array(z.string()),
  tags: z.array(z.string()).default([]),
  developers: z.array(z.string()).default([]),
  publishers: z.array(z.string()).default([]),
  deckStatus: z.string().nullable().optional(),
  releaseDate: z.string().nullable().optional(),
  isFree: z.boolean().optional(),
  minPlayers: z.number().nullable(),
  maxPlayers: z.number().nullable(),
  playerMaxes: z.array(z.number()).nullable().optional(),
  playerCountSource: z.enum(["igdb", "steam_tag"]).nullable().optional(),
  onlinePlayers: OnlinePlayersSchema.nullable().optional(),
  youOwn: z.boolean(),
  yourPlaytimeHours: z.number().nullable(),
  friendOwners: z.array(GameOwnerSchema),
  price: z.object({
    current: z.number().nullable(),
    lowest: z.number().nullable(),
    historicalLow: z.number().nullable(),
    historicalHigh: z.number().nullable(),
    currency: z.string(),
    history: z.array(z.object({ date: z.string(), price: z.number() })),
  }),
  review: z
    .object({
      score: z.number().nullable(),
      description: z.string().nullable(),
      totalPositive: z.number(),
      totalNegative: z.number(),
      totalReviews: z.number(),
      storedScore: z.number().nullable(),
      histogram: z
        .array(
          z.object({
            date: z.number(),
            recommendationsUp: z.number(),
            recommendationsDown: z.number(),
          }),
        )
        .optional(),
    })
    .nullable(),
  hltb: z
    .object({
      mainHours: z.number().nullable(),
      extraHours: z.number().nullable(),
      completionistHours: z.number().nullable(),
      sourceUrl: z.string().nullable(),
    })
    .nullable(),
  news: z
    .array(
      z.object({
        gid: z.string(),
        title: z.string(),
        url: z.string(),
        contents: z.string(),
        date: z.number(),
        feedLabel: z.string(),
        author: z.string(),
        tags: z.array(z.string()),
      }),
    )
    .optional(),
  achievements: z
    .object({
      unlocked: z.number().nullable(),
      total: z.number().nullable(),
      pct: z.number().nullable(),
      global: z.array(
        z.object({
          name: z.string(),
          displayName: z.string(),
          description: z.string(),
          percent: z.number(),
          icon: z.string().nullable(),
          unlocked: z.boolean().nullable(),
          unlockTime: z.string().nullable().optional(),
        }),
      ),
    })
    .nullable()
    .optional(),
  platforms: z.array(z.string()).optional(),
  metacriticScore: z.number().nullable().optional(),
  userStatus: LibraryUserStatusSchema.nullable().optional(),
  sessions90d: z
    .object({
      days: z.array(z.object({ date: z.string(), minutes: z.number() })),
      count: z.number(),
      avgMinutes: z.number(),
    })
    .nullable()
    .optional(),
  dlc: z
    .array(
      z.object({
        appId: z.number(),
        name: z.string(),
        headerImage: z.string().nullable(),
        finalPrice: z.number().nullable(),
        currency: z.string().nullable(),
        discountPercent: z.number(),
      }),
    )
    .optional(),
  packages: z
    .array(
      z.object({
        packageId: z.number(),
        name: z.string(),
        headerImage: z.string().nullable(),
        finalPrice: z.number().nullable(),
        currency: z.string().nullable(),
        discountPercent: z.number(),
        appCount: z.number(),
      }),
    )
    .optional(),
});
export type GameDetail = z.infer<typeof GameDetailSchema>;

export const FamilyGameDetailSchema = GameDetailSchema.extend({
  isFamilyShareable: z.boolean(),
  familyOwners: z.array(
    GameOwnerSchema.extend({
      isMe: z.boolean(),
      role: z.string(),
    }),
  ),
  playtime: z.object({
    familyTotalHours: z.number(),
    ownersWithPlaytime: z.number(),
  }),
});
export type FamilyGameDetail = z.infer<typeof FamilyGameDetailSchema>;

export {
  SearchGameHitSchema,
  SearchMusicAlbumHitSchema,
  SearchMusicArtistHitSchema,
  SearchMusicTrackHitSchema,
  SearchQuerySchema,
  SearchReadHitSchema,
  SearchResultSchema,
  SearchWatchHitSchema,
  type SearchGameHit,
  type SearchMusicAlbumHit,
  type SearchMusicArtistHit,
  type SearchMusicTrackHit,
  type SearchQuery,
  type SearchReadHit,
  type SearchResult,
  type SearchWatchHit,
} from "./search-schema";

export {
  SEARCH_SCOPES,
  formatSearchChips,
  isDurationFilterValue,
  parseSearchQuery,
  parseSinceDate,
  shouldSearchScope,
  textForScope,
  type ParsedSearchQuery,
  type SearchActivityKind,
  type SearchScope,
} from "./search-query";

export const SyncJobSchema = z.object({
  id: z.string(),
  type: z.string(),
  status: z.enum(["pending", "running", "completed", "failed"]),
  error: z.string().nullable(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
});
export type SyncJob = z.infer<typeof SyncJobSchema>;

export const PlayNextItemSchema = z.object({
  appId: z.number(),
  name: z.string(),
  headerImage: z.string().nullable(),
  playtimeForever: z.number(),
  lastPlayedAt: z.string().nullable(),
  score: z.number(),
  reasons: z.array(z.string()),
  deckStatus: z.string().nullable().optional(),
  genres: z.array(z.string()),
});
export type PlayNextItem = z.infer<typeof PlayNextItemSchema>;

export const NotificationSchema = z.object({
  id: z.string(),
  type: z.string(),
  title: z.string(),
  body: z.string(),
  href: z.string().nullable(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});
export type AppNotification = z.infer<typeof NotificationSchema>;

export const DealAlertSchema = z.object({
  store: StoreSchema.optional(),
  externalId: z.string().optional(),
  appId: z.number().nullable().optional(),
  name: z.string(),
  headerImage: z.string().nullable(),
  currentPrice: z.number().nullable(),
  lowestPrice: z.number().nullable(),
  targetPrice: z.number().nullable(),
  shouldBuyScore: z.number().nullable(),
  discountPercent: z.number().nullable().optional(),
  reason: z.enum(["target", "historical_low", "strong_score"]),
});
export type DealAlert = z.infer<typeof DealAlertSchema>;

export const FriendsListResponseSchema = z.object({
  friends: z.array(FriendSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  meta: z.object({
    totalFriends: z.number(),
    librariesCached: z.number(),
    libraryCacheLimit: z.number(),
    gamesPerFriendLimit: z.number(),
    truncated: z.boolean(),
    lastSyncedAt: z.string().nullable(),
    onlineCount: z.number().optional(),
    presenceSyncedAt: z.string().nullable().optional(),
  }),
});
export type FriendsListResponse = z.infer<typeof FriendsListResponseSchema>;

export const TrendingFriendSampleSchema = z.object({
  steamId: z.string(),
  personaName: z.string(),
  avatarUrl: z.string().nullable(),
});
export type TrendingFriendSample = z.infer<typeof TrendingFriendSampleSchema>;

export const TrendingGameSchema = z.object({
  appId: z.number(),
  name: z.string(),
  headerImage: z.string().nullable(),
  /** Friends shelf: how many sampled friends played this in the last 2 weeks. */
  friendCount: z.number().optional(),
  /** Friends shelf: sum of playtime_2weeks across friends (minutes). */
  totalPlaytimeMinutes: z.number().optional(),
  sampleFriends: z.array(TrendingFriendSampleSchema).optional(),
  /** Global shelf: Steam Charts rank (1-based). */
  rank: z.number().optional(),
  peakPlayers: z.number().optional(),
  /** Live concurrent players (concurrent shelf). */
  concurrentPlayers: z.number().optional(),
  /** Positive = rose vs last week / prior period. */
  rankChange: z.number().nullable().optional(),
  deckStatus: z.string().nullable().optional(),
  owned: z.boolean().optional(),
});
export type TrendingGame = z.infer<typeof TrendingGameSchema>;

const TrendingShelfMetaSchema = z.object({
  rollupDate: z.string().nullable().optional(),
  lastUpdate: z.string().nullable().optional(),
  pageName: z.string().nullable().optional(),
  period: z.number().nullable().optional(),
  source: z.string(),
});

export const TrendingShelfSchema = z.object({
  games: z.array(TrendingGameSchema),
  meta: TrendingShelfMetaSchema,
});
export type TrendingShelf = z.infer<typeof TrendingShelfSchema>;

export const TrendingResponseSchema = z.object({
  friends: z.object({
    games: z.array(TrendingGameSchema),
    meta: z.object({
      friendsTotal: z.number(),
      friendsSampled: z.number(),
      friendsWithData: z.number(),
      friendsFailed: z.number(),
      cached: z.boolean(),
      truncated: z.boolean(),
      windowDays: z.number(),
    }),
  }),
  global: z.object({
    games: z.array(TrendingGameSchema),
    meta: z.object({
      rollupDate: z.string().nullable(),
      source: z.literal("steam_charts"),
    }),
  }),
  concurrent: TrendingShelfSchema.optional(),
  deck: TrendingShelfSchema.optional(),
  topReleases: TrendingShelfSchema.optional(),
});
export type TrendingResponse = z.infer<typeof TrendingResponseSchema>;

/** Poster/sidebar label: party/lobby MAX:5 or MAX:3/5/8 */
export function formatPlayerMaxLabel(
  maxes: number[] | null | undefined,
): string | null {
  if (!maxes?.length) return null;
  const cleaned = [...new Set(maxes)]
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  if (!cleaned.length) return null;
  return `MAX:${cleaned.join("/")}`;
}

/* ─── Music service DTOs ─── */

export const MusicHealthSchema = z.object({
  ok: z.boolean(),
  service: z.literal("questorylabs-music"),
  mode: z.string().optional(),
  database: z
    .object({
      provider: z.string(),
      urlConfigured: z.boolean(),
    })
    .optional(),
  ingestConfigured: z.boolean().optional(),
  lastfmConfigured: z.boolean().optional(),
});
export type MusicHealth = z.infer<typeof MusicHealthSchema>;

export const MusicRangeSchema = z.enum(["day", "week", "month", "year", "all"]);
export type MusicRange = z.infer<typeof MusicRangeSchema>;

export const MusicOverviewSchema = z.object({
  username: z.string(),
  totalListens: z.number(),
  uniqueTracks: z.number(),
  uniqueArtists: z.number(),
  latestListenAt: z.string().nullable(),
  earliestListenAt: z.string().nullable(),
  streakDays: z.number(),
});
export type MusicOverview = z.infer<typeof MusicOverviewSchema>;

export const MusicTopItemSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  title: z.string().optional(),
  artistName: z.string().optional(),
  releaseTitle: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  slug: z.string().optional(),
  count: z.number(),
});
export type MusicTopItem = z.infer<typeof MusicTopItemSchema>;

export const MusicTopsResponseSchema = z.object({
  periodListens: z.number(),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  items: z.array(MusicTopItemSchema),
});
export type MusicTopsResponse = z.infer<typeof MusicTopsResponseSchema>;

export const MusicTimeBucketSchema = z.object({
  key: z.string(),
  label: z.string(),
  count: z.number(),
  minutes: z.number().optional(),
});
export type MusicTimeBucket = z.infer<typeof MusicTimeBucketSchema>;

export const MusicRecentListenSchema = z.object({
  id: z.string(),
  listenedAt: z.string(),
  track: z.object({
    id: z.string(),
    title: z.string(),
    artistId: z.string().optional(),
    artistName: z.string(),
    releaseId: z.string().nullable().optional(),
    releaseTitle: z.string().nullable(),
    imageUrl: z.string().nullable(),
    genres: z.array(z.string()),
  }),
  mediaPlayer: z.string().nullable().optional(),
  submissionClient: z.string().nullable().optional(),
  musicService: z.string().nullable().optional(),
});
export type MusicRecentListen = z.infer<typeof MusicRecentListenSchema>;

export const MusicRecentPageSchema = z.object({
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  items: z.array(MusicRecentListenSchema),
});
export type MusicRecentPage = z.infer<typeof MusicRecentPageSchema>;

export const MusicListenSourceSchema = z.enum([
  "lastfm",
  "spotify",
  "listenbrainz",
  "imports",
]);
export type MusicListenSource = z.infer<typeof MusicListenSourceSchema>;

export const MusicRecentQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  source: MusicListenSourceSchema.optional(),
});
export type MusicRecentQuery = z.infer<typeof MusicRecentQuerySchema>;

export const MusicInsightNamedCountSchema = z.object({
  id: z.string(),
  name: z.string(),
  count: z.number(),
});

export const MusicInsightsSchema = z.object({
  range: MusicRangeSchema,
  periodListens: z.number(),
  peakHour: z
    .object({ hour: z.number(), label: z.string(), count: z.number() })
    .nullable(),
  peakDow: z
    .object({ day: z.number(), label: z.string(), count: z.number() })
    .nullable(),
  topGenre: MusicInsightNamedCountSchema.nullable(),
  topMood: MusicInsightNamedCountSchema.nullable(),
  listeningMinutes: z.number(),
  listensWithDuration: z.number(),
  durationCoverage: z.number(),
  newArtists: z.number(),
  newTracks: z.number(),
  topTrackShare: z.number(),
  uniqueArtists: z.number(),
  uniqueTracks: z.number(),
  serviceBreakdown: z.array(
    z.object({ name: z.string(), count: z.number() }),
  ),
  longestStreakDays: z.number().optional(),
  compare: z.object({
    previousListens: z.number().nullable(),
    deltaPct: z.number().nullable(),
    previousMinutes: z.number().nullable().optional(),
    minutesDeltaPct: z.number().nullable().optional(),
  }),
});
export type MusicInsights = z.infer<typeof MusicInsightsSchema>;

export const MusicBreakdownResponseSchema = z.object({
  periodListens: z.number(),
  items: z.array(MusicTimeBucketSchema),
});
export type MusicBreakdownResponse = z.infer<
  typeof MusicBreakdownResponseSchema
>;

export const MusicPlayingNowSchema = z
  .object({
    updatedAt: z.string(),
    startedAt: z.string().nullable().optional(),
    source: z.string().nullable().optional(),
    track: z.object({
      id: z.string(),
      title: z.string(),
      artistId: z.string(),
      artistName: z.string(),
      releaseId: z.string().nullable(),
      releaseTitle: z.string().nullable(),
      imageUrl: z.string().nullable(),
      year: z.number().nullable().optional(),
      durationMs: z.number().nullable().optional(),
    }),
  })
  .nullable();
export type MusicPlayingNow = z.infer<typeof MusicPlayingNowSchema>;

export const MusicNamedCountSchema = z.object({
  id: z.string(),
  name: z.string(),
  count: z.number(),
});
export type MusicNamedCount = z.infer<typeof MusicNamedCountSchema>;

export const MusicTrackPeakHourSchema = z.object({
  hour: z.number(),
  label: z.string(),
  count: z.number(),
});
export type MusicTrackPeakHour = z.infer<typeof MusicTrackPeakHourSchema>;

export const MusicTrackPeakDowSchema = z.object({
  day: z.number(),
  label: z.string(),
  count: z.number(),
});
export type MusicTrackPeakDow = z.infer<typeof MusicTrackPeakDowSchema>;

export const MusicArtistRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  userDisplayName: z.string().nullable().optional(),
});
export type MusicArtistRef = z.infer<typeof MusicArtistRefSchema>;

export const MusicTrackDetailSchema = z.object({
  range: MusicRangeSchema,
  track: z.object({
    id: z.string(),
    title: z.string(),
    userDisplayName: z.string().nullable().optional(),
    artistName: z.string(),
    artistId: z.string(),
    artists: z.array(MusicArtistRefSchema).optional(),
    releaseTitle: z.string().nullable(),
    releaseId: z.string().nullable(),
    imageUrl: z.string().nullable(),
    releaseImageManual: z.boolean().optional(),
    recordingMbid: z.string().nullable().optional(),
    spotifyId: z.string().nullable().optional(),
    durationMs: z.number().nullable().optional(),
    genres: z.array(
      z.object({
        name: z.string(),
        kind: z.string().optional(),
        source: z.string().optional(),
      }),
    ),
  }),
  listenCount: z.number(),
  firstListenAt: z.string().nullable().optional(),
  latestListenAt: z.string().nullable().optional(),
  listeningMinutes: z.number(),
  uniqueDays: z.number(),
  avgListensPerDay: z.number(),
  peakHour: MusicTrackPeakHourSchema.nullable(),
  peakDow: MusicTrackPeakDowSchema.nullable(),
  topService: z.object({ name: z.string(), count: z.number() }).nullable(),
});
export type MusicTrackDetail = z.infer<typeof MusicTrackDetailSchema>;

export const MusicTrackListenRowSchema = z.object({
  id: z.string(),
  listenedAt: z.string(),
  musicService: z.string().nullable().optional(),
  mediaPlayer: z.string().nullable().optional(),
});
export type MusicTrackListenRow = z.infer<typeof MusicTrackListenRowSchema>;

export const MusicTrackListenPageSchema = z.object({
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  items: z.array(MusicTrackListenRowSchema),
});
export type MusicTrackListenPage = z.infer<typeof MusicTrackListenPageSchema>;

export const MusicHeatmapSchema = z.object({
  dayLabels: z.array(z.string()),
  hourLabels: z.array(z.string()),
  cells: z.array(
    z.object({
      day: z.number(),
      hour: z.number(),
      count: z.number(),
    }),
  ),
  maxCount: z.number(),
});
export type MusicHeatmap = z.infer<typeof MusicHeatmapSchema>;

export const MusicArtistDetailSchema = z.object({
  range: MusicRangeSchema,
  artist: z.object({
    id: z.string(),
    name: z.string(),
    userDisplayName: z.string().nullable().optional(),
    mbid: z.string().nullable().optional(),
    imageUrl: z.string().nullable().optional(),
    imageManual: z.boolean().optional(),
    genres: z.array(z.string()),
  }),
  listenCount: z.number(),
  firstListenAt: z.string().nullable().optional(),
  latestListenAt: z.string().nullable().optional(),
  listeningMinutes: z.number().optional(),
  peakHour: MusicTrackPeakHourSchema.nullable().optional(),
  peakDow: MusicTrackPeakDowSchema.nullable().optional(),
  rank: z.number().nullable().optional(),
  topTracks: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      releaseTitle: z.string().nullable().optional(),
      imageUrl: z.string().nullable().optional(),
      count: z.number(),
    }),
  ),
  topAlbums: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      imageUrl: z.string().nullable().optional(),
      year: z.number().nullable().optional(),
      count: z.number(),
    }),
  ),
  topMoods: z.array(MusicNamedCountSchema),
});
export type MusicArtistDetail = z.infer<typeof MusicArtistDetailSchema>;

export const MusicMoverSchema = z.object({
  id: z.string(),
  name: z.string(),
  artistName: z.string().optional(),
  count: z.number(),
  previousCount: z.number(),
  rank: z.number(),
  previousRank: z.number().nullable(),
  delta: z.number().nullable(),
  isNew: z.boolean(),
});
export type MusicMover = z.infer<typeof MusicMoverSchema>;

export const MusicMoversResponseSchema = z.object({
  kind: z.enum(["artists", "albums", "tracks", "genres", "moods"]),
  range: MusicRangeSchema,
  periodListens: z.number(),
  previousListens: z.number(),
  concentration: z.object({
    topN: z.number(),
    share: z.number(),
    previousShare: z.number().nullable(),
    delta: z.number().nullable(),
  }),
  movers: z.array(MusicMoverSchema),
});
export type MusicMoversResponse = z.infer<typeof MusicMoversResponseSchema>;

export const MusicAlbumDetailSchema = z.object({
  range: MusicRangeSchema,
  album: z.object({
    id: z.string(),
    title: z.string(),
    userDisplayName: z.string().nullable().optional(),
    year: z.number().nullable().optional(),
    imageUrl: z.string().nullable().optional(),
    imageManual: z.boolean().optional(),
    mbid: z.string().nullable().optional(),
    artistId: z.string().nullable(),
    artistName: z.string().nullable(),
  }),
  listenCount: z.number(),
  firstListenAt: z.string().nullable().optional(),
  latestListenAt: z.string().nullable().optional(),
  listeningMinutes: z.number(),
  peakHour: MusicTrackPeakHourSchema.nullable(),
  peakDow: MusicTrackPeakDowSchema.nullable(),
  topTracks: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      durationMs: z.number().nullable().optional(),
      count: z.number(),
    }),
  ),
  topMoods: z.array(MusicNamedCountSchema),
});
export type MusicAlbumDetail = z.infer<typeof MusicAlbumDetailSchema>;

export const MusicAlbumListenRowSchema = z.object({
  id: z.string(),
  listenedAt: z.string(),
  track: z.object({
    id: z.string(),
    title: z.string(),
  }),
  musicService: z.string().nullable().optional(),
  mediaPlayer: z.string().nullable().optional(),
});
export type MusicAlbumListenRow = z.infer<typeof MusicAlbumListenRowSchema>;

export const MusicAlbumListenPageSchema = z.object({
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  items: z.array(MusicAlbumListenRowSchema),
});
export type MusicAlbumListenPage = z.infer<typeof MusicAlbumListenPageSchema>;

export const MusicArtistUpdateSchema = z.object({
  displayName: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
});
export type MusicArtistUpdate = z.infer<typeof MusicArtistUpdateSchema>;

export const MusicAlbumUpdateSchema = z.object({
  displayName: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
});
export type MusicAlbumUpdate = z.infer<typeof MusicAlbumUpdateSchema>;

export const MusicTrackUpdateSchema = z.object({
  displayName: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
});
export type MusicTrackUpdate = z.infer<typeof MusicTrackUpdateSchema>;

export const MusicEntityRefSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
});
export type MusicEntityRef = z.infer<typeof MusicEntityRefSchema>;

export const MusicCatalogSuggestKindSchema = z.enum([
  "artist",
  "album",
  "track",
]);
export type MusicCatalogSuggestKind = z.infer<
  typeof MusicCatalogSuggestKindSchema
>;

export const MusicCatalogSuggestItemSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  isNew: z.boolean().optional(),
});
export type MusicCatalogSuggestItem = z.infer<
  typeof MusicCatalogSuggestItemSchema
>;

export const MusicCatalogSuggestResponseSchema = z.object({
  items: z.array(MusicCatalogSuggestItemSchema),
});
export type MusicCatalogSuggestResponse = z.infer<
  typeof MusicCatalogSuggestResponseSchema
>;

export const MusicCorrectionSaveSchema = z.object({
  trackTitle: z.string().min(1).optional(),
  albumTitle: z.string().nullable().optional(),
  artists: z.array(MusicEntityRefSchema).min(1).optional(),
  artistName: z.string().min(1).optional(),
  displayName: z.string().nullable().optional(),
});
export type MusicCorrectionSave = z.infer<typeof MusicCorrectionSaveSchema>;

export const MusicTrackMergeSchema = z.object({
  targetTrackId: z.string().min(1),
});
export type MusicTrackMerge = z.infer<typeof MusicTrackMergeSchema>;

export const MusicTrackMergeResultSchema = z.object({
  ok: z.literal(true),
  trackId: z.string(),
  mergedListenCount: z.number(),
});
export type MusicTrackMergeResult = z.infer<typeof MusicTrackMergeResultSchema>;

export const MusicCorrectionFormSchema = z.object({
  kind: z.enum(["track", "album", "artist"]),
  original: z.object({
    title: z.string().optional(),
    artistName: z.string().optional(),
    albumTitle: z.string().nullable().optional(),
  }),
  current: z.object({
    title: z.string().optional(),
    displayName: z.string().nullable().optional(),
    artistCredit: z.string().nullable().optional(),
    artists: z.array(MusicArtistRefSchema).optional(),
    albumTitle: z.string().nullable().optional(),
    albumId: z.string().nullable().optional(),
  }),
  hasRule: z.boolean(),
  sourceListenCount: z.number().optional(),
});
export type MusicCorrectionForm = z.infer<typeof MusicCorrectionFormSchema>;

/* ─── Watch service DTOs ─── */

export const WatchHealthSchema = z.object({
  ok: z.boolean(),
  service: z.literal("questorylabs-watch"),
  mode: z.string().optional(),
  database: z
    .object({
      provider: z.string(),
      urlConfigured: z.boolean(),
    })
    .optional(),
  traktConfigured: z.boolean().optional(),
  tmdbConfigured: z.boolean().optional(),
});
export type WatchHealth = z.infer<typeof WatchHealthSchema>;

export const WatchRangeSchema = z.enum(["day", "week", "month", "year", "all"]);
export type WatchRange = z.infer<typeof WatchRangeSchema>;

export const WatchMediaTypeSchema = z.enum(["movie", "show"]);
export type WatchMediaType = z.infer<typeof WatchMediaTypeSchema>;

export const WatchOverviewSchema = z.object({
  userId: z.string(),
  personaName: z.string(),
  totalWatches: z.number(),
  uniqueTitles: z.number(),
  totalMinutes: z.number(),
  latestWatchAt: z.string().nullable(),
  earliestWatchAt: z.string().nullable(),
  streakDays: z.number(),
});
export type WatchOverview = z.infer<typeof WatchOverviewSchema>;

export const WatchTopItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string().optional(),
  posterUrl: z.string().nullable().optional(),
  count: z.number(),
  minutes: z.number().optional(),
});
export type WatchTopItem = z.infer<typeof WatchTopItemSchema>;

export const WatchTimeBucketSchema = z.object({
  key: z.string(),
  label: z.string(),
  count: z.number(),
});
export type WatchTimeBucket = z.infer<typeof WatchTimeBucketSchema>;

export const WatchRecentEventSchema = z.object({
  id: z.string(),
  watchedAt: z.string(),
  source: z.string(),
  precision: z.string(),
  rating: z.number().nullable().optional(),
  progress: z.number().optional(),
  title: z.object({
    id: z.string(),
    name: z.string(),
    type: z.string(),
    posterUrl: z.string().nullable(),
    genres: z.array(z.string()),
  }),
  episode: z
    .object({
      id: z.string(),
      seasonNumber: z.number(),
      episodeNumber: z.number(),
      name: z.string().nullable(),
    })
    .nullable(),
});
export type WatchRecentEvent = z.infer<typeof WatchRecentEventSchema>;

export const WatchRecentPageSchema = z.object({
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  items: z.array(WatchRecentEventSchema),
});
export type WatchRecentPage = z.infer<typeof WatchRecentPageSchema>;

export const WatchInsightNamedCountSchema = z.object({
  id: z.string(),
  name: z.string(),
  count: z.number(),
});

export const WatchInsightsSchema = z.object({
  range: WatchRangeSchema,
  type: z.enum(["all", "movie", "show"]),
  periodWatches: z.number(),
  peakHour: z
    .object({ hour: z.number(), label: z.string(), count: z.number() })
    .nullable(),
  peakDow: z
    .object({ day: z.number(), label: z.string(), count: z.number() })
    .nullable(),
  topGenre: WatchInsightNamedCountSchema.nullable(),
  watchingMinutes: z.number(),
  watchesWithRuntime: z.number(),
  runtimeCoverage: z.number(),
  newTitles: z.number(),
  topTitleShare: z.number(),
  uniqueTitles: z.number(),
  movieWatches: z.number(),
  showWatches: z.number(),
  movieMinutes: z.number(),
  showMinutes: z.number(),
  uniqueMovies: z.number(),
  uniqueShows: z.number(),
  sourceBreakdown: z.array(
    z.object({ name: z.string(), count: z.number() }),
  ),
  compare: z.object({
    previousWatches: z.number().nullable(),
    deltaPct: z.number().nullable(),
    previousWatchingMinutes: z.number().nullable().optional(),
    watchingMinutesDeltaPct: z.number().nullable().optional(),
  }),
});
export type WatchInsights = z.infer<typeof WatchInsightsSchema>;

export const WatchBreakdownResponseSchema = z.object({
  periodWatches: z.number(),
  items: z.array(WatchTimeBucketSchema),
});
export type WatchBreakdownResponse = z.infer<
  typeof WatchBreakdownResponseSchema
>;

export const WatchTitleEpisodeSchema = z.object({
  seasonNumber: z.number(),
  episodeNumber: z.number(),
  name: z.string().nullable(),
  airDate: z.string().nullable(),
  runtimeMinutes: z.number().nullable(),
  watchCount: z.number(),
  lastWatchedAt: z.string().nullable(),
});
export type WatchTitleEpisode = z.infer<typeof WatchTitleEpisodeSchema>;

export const WatchTitleSeasonSchema = z.object({
  seasonNumber: z.number(),
  name: z.string().nullable(),
  episodeCount: z.number().nullable(),
  watchedEpisodes: z.number(),
  episodes: z.array(WatchTitleEpisodeSchema),
});
export type WatchTitleSeason = z.infer<typeof WatchTitleSeasonSchema>;

export const WatchContinueItemSchema = z.object({
  title: z.object({
    id: z.string(),
    name: z.string(),
    posterUrl: z.string().nullable(),
    backdropUrl: z.string().nullable(),
    totalEpisodes: z.number().nullable(),
  }),
  anime: z.boolean(),
  lastWatchedAt: z.string(),
  last: z.object({ seasonNumber: z.number(), episodeNumber: z.number() }),
  next: z
    .object({
      seasonNumber: z.number(),
      episodeNumber: z.number(),
      name: z.string().nullable(),
    })
    .nullable(),
  watchedEpisodes: z.number(),
  progress: z.number().nullable(),
});
export type WatchContinueItem = z.infer<typeof WatchContinueItemSchema>;

export const WatchContinueResponseSchema = z.object({
  items: z.array(WatchContinueItemSchema),
});
export type WatchContinueResponse = z.infer<typeof WatchContinueResponseSchema>;

export const WatchTitleDetailSchema = z.object({
  range: WatchRangeSchema,
  title: z.object({
    id: z.string(),
    name: z.string(),
    displayName: z.string().nullable().optional(),
    type: z.string(),
    year: z.number().nullable().optional(),
    overview: z.string().nullable().optional(),
    posterUrl: z.string().nullable().optional(),
    imageManual: z.boolean().optional(),
    genres: z.array(z.string()),
    backdropUrl: z.string().nullable().optional(),
    tmdbId: z.number().nullable().optional(),
    imdbId: z.string().nullable().optional(),
    anilistId: z.number().nullable().optional(),
    malId: z.number().nullable().optional(),
    status: z.string().nullable().optional(),
    lastAirDate: z.string().nullable().optional(),
    totalEpisodes: z.number().nullable().optional(),
  }),
  eventCount: z.number(),
  firstWatchAt: z.string().nullable().optional(),
  latestWatchAt: z.string().nullable().optional(),
  userRating: z.number().nullable().optional(),
  totalMinutesWatched: z.number().optional(),
  distinctEpisodesWatched: z.number().optional(),
  seasons: z.array(WatchTitleSeasonSchema).optional(),
  topEpisodes: z.array(
    z.object({
      id: z.string(),
      seasonNumber: z.number(),
      episodeNumber: z.number(),
      name: z.string().nullable().optional(),
      count: z.number(),
    }),
  ),
  recentEvents: z.array(
    z.object({
      id: z.string(),
      watchedAt: z.string(),
      source: z.string(),
      rating: z.number().nullable().optional(),
      episode: z
        .object({
          seasonNumber: z.number(),
          episodeNumber: z.number(),
          name: z.string().nullable().optional(),
        })
        .nullable()
        .optional(),
    }),
  ),
});
export type WatchTitleDetail = z.infer<typeof WatchTitleDetailSchema>;

export const WatchTitleUpdateSchema = z.object({
  displayName: z.string().nullable().optional(),
  posterUrl: z.string().nullable().optional(),
});
export type WatchTitleUpdate = z.infer<typeof WatchTitleUpdateSchema>;

export * from "./watch-manual";

/* ─── Read service DTOs (manga / print) ─── */

export const ReadRangeSchema = z.enum(["day", "week", "month", "year", "all"]);
export type ReadRange = z.infer<typeof ReadRangeSchema>;

export const ReadFormatSchema = z.enum([
  "manga",
  "manhwa",
  "manhua",
  "novel",
  "one_shot",
  "other",
]);
export type ReadFormat = z.infer<typeof ReadFormatSchema>;

export const ReadListStatusSchema = z.enum([
  "reading",
  "completed",
  "planning",
  "paused",
  "dropped",
  "repeating",
]);
export type ReadListStatus = z.infer<typeof ReadListStatusSchema>;

export const ReadOverviewSchema = z.object({
  userId: z.string(),
  personaName: z.string(),
  totalEvents: z.number(),
  uniqueTitles: z.number(),
  chaptersLogged: z.number(),
  volumesLogged: z.number(),
  completionRate: z.number(),
  inProgress: z.number(),
  latestReadAt: z.string().nullable(),
  earliestReadAt: z.string().nullable(),
  streakDays: z.number(),
});
export type ReadOverview = z.infer<typeof ReadOverviewSchema>;

export const ReadTopItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  format: z.string().optional(),
  coverUrl: z.string().nullable().optional(),
  count: z.number(),
});
export type ReadTopItem = z.infer<typeof ReadTopItemSchema>;

export const ReadTimeBucketSchema = z.object({
  key: z.string(),
  label: z.string(),
  count: z.number(),
});
export type ReadTimeBucket = z.infer<typeof ReadTimeBucketSchema>;

export const ReadRecentEventSchema = z.object({
  id: z.string(),
  readAt: z.string(),
  source: z.string(),
  status: z.string().nullable(),
  chaptersRead: z.number().nullable(),
  volumesRead: z.number().nullable(),
  progress: z.number(),
  precision: z.string(),
  title: z.object({
    id: z.string(),
    name: z.string(),
    format: z.string(),
    coverUrl: z.string().nullable(),
    genres: z.array(z.string()),
  }),
  titleChapters: z.number().nullable().optional(),
});
export type ReadRecentEvent = z.infer<typeof ReadRecentEventSchema>;

export const ReadRecentPageSchema = z.object({
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  items: z.array(ReadRecentEventSchema),
});
export type ReadRecentPage = z.infer<typeof ReadRecentPageSchema>;

export const ReadInsightNamedCountSchema = z.object({
  id: z.string(),
  name: z.string(),
  count: z.number(),
});

export const ReadInsightsSchema = z.object({
  range: ReadRangeSchema,
  format: z.enum([
    "all",
    "manga",
    "manhwa",
    "manhua",
    "novel",
    "one_shot",
    "other",
  ]),
  periodEvents: z.number(),
  peakHour: z
    .object({ hour: z.number(), label: z.string(), count: z.number() })
    .nullable(),
  peakDow: z
    .object({ day: z.number(), label: z.string(), count: z.number() })
    .nullable(),
  topGenre: ReadInsightNamedCountSchema.nullable(),
  chaptersLogged: z.number(),
  newTitles: z.number(),
  topTitleShare: z.number(),
  uniqueTitles: z.number(),
  formatBreakdown: z.array(
    z.object({ name: z.string(), count: z.number() }),
  ),
  statusBreakdown: z.array(
    z.object({ name: z.string(), count: z.number() }),
  ),
  sourceBreakdown: z.array(
    z.object({ name: z.string(), count: z.number() }),
  ),
  compare: z.object({
    previousEvents: z.number().nullable(),
    deltaPct: z.number().nullable(),
    previousChapters: z.number().nullable().optional(),
    chaptersDeltaPct: z.number().nullable().optional(),
  }),
});
export type ReadInsights = z.infer<typeof ReadInsightsSchema>;

export const ReadBreakdownResponseSchema = z.object({
  periodEvents: z.number(),
  items: z.array(ReadTimeBucketSchema),
});
export type ReadBreakdownResponse = z.infer<
  typeof ReadBreakdownResponseSchema
>;

export const ReadTitleDetailSchema = z.object({
  range: ReadRangeSchema,
  title: z.object({
    id: z.string(),
    name: z.string(),
    displayName: z.string().nullable().optional(),
    format: z.string(),
    year: z.number().nullable().optional(),
    overview: z.string().nullable().optional(),
    coverUrl: z.string().nullable().optional(),
    imageManual: z.boolean().optional(),
    publishingStatus: z.string().nullable().optional(),
    chapters: z.number().nullable().optional(),
    volumes: z.number().nullable().optional(),
    genres: z.array(z.string()),
    anilistId: z.number().nullable().optional(),
    malId: z.number().nullable().optional(),
  }),
  listStatus: ReadListStatusSchema.nullable().optional(),
  progressChapters: z.number().nullable().optional(),
  progressVolumes: z.number().nullable().optional(),
  score: z.number().nullable().optional(),
  pace: z
    .object({
      chaptersPerWeek: z.number(),
      weeksToFinish: z.number().nullable(),
    })
    .nullable()
    .optional(),
  eventCount: z.number(),
  firstReadAt: z.string().nullable().optional(),
  latestReadAt: z.string().nullable().optional(),
  recentEvents: z.array(
    z.object({
      id: z.string(),
      readAt: z.string(),
      source: z.string(),
      status: z.string().nullable().optional(),
      chaptersRead: z.number().nullable().optional(),
      volumesRead: z.number().nullable().optional(),
    }),
  ),
});
export type ReadTitleDetail = z.infer<typeof ReadTitleDetailSchema>;

export const ReadTitleUpdateSchema = z.object({
  displayName: z.string().nullable().optional(),
  coverUrl: z.string().nullable().optional(),
});
export type ReadTitleUpdate = z.infer<typeof ReadTitleUpdateSchema>;

export const ReadLibraryItemSchema = z.object({
  id: z.string(),
  listStatus: ReadListStatusSchema,
  score: z.number().nullable(),
  progressChapters: z.number(),
  progressVolumes: z.number(),
  listedAt: z.string().nullable(),
  title: z.object({
    id: z.string(),
    name: z.string(),
    format: z.string(),
    category: z.string().nullable().optional(),
    coverUrl: z.string().nullable(),
    chapters: z.number().nullable(),
    volumes: z.number().nullable(),
    year: z.number().nullable(),
    genres: z.array(z.string()),
  }),
});
export type ReadLibraryItem = z.infer<typeof ReadLibraryItemSchema>;

export const ReadLibrarySortSchema = z.enum(["updated", "score", "title"]);
export type ReadLibrarySort = z.infer<typeof ReadLibrarySortSchema>;

export const ReadLibraryPageSchema = z.object({
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  items: z.array(ReadLibraryItemSchema),
  statusCounts: z
    .array(z.object({ status: z.string(), count: z.number() }))
    .optional(),
  genreOptions: z.array(z.string()).optional(),
});
export type ReadLibraryPage = z.infer<typeof ReadLibraryPageSchema>;

export * from "./media-shelf";

export {
  ScraperConfigBodySchema,
  ScraperConfigRecordSchema,
  ScraperDefinitionSchema,
  ScraperEngineSchema,
  ScraperFieldAttrSchema,
  ScraperFieldRuleSchema,
  ScraperFieldTransformSchema,
  ScraperLimitsSchema,
  ScraperPaginationSchema,
  ScraperStopSchema,
  ScraperIterationBodySchema,
  ScraperIterationRecordSchema,
  ScraperIterationStatusSchema,
  ScraperProviderDetailSchema,
  ScraperProviderSummarySchema,
  ScraperTestRequestSchema,
  ScraperTestResponseSchema,
  type ScraperIterationBody,
  type ScraperIterationRecord,
  type ScraperIterationStatus,
  type ScraperProviderDetail,
  type ScraperProviderSummary,
  type ScraperConfigBody,
  type ScraperConfigRecord,
  type ScraperDefinition,
  type ScraperEngine,
  type ScraperFieldAttr,
  type ScraperFieldRule,
  type ScraperFieldTransform,
  type ScraperLimits,
  type ScraperPagination,
  type ScraperStop,
  type ScraperTestRequest,
  type ScraperTestResponse,
} from "./scraper-schema";

export {
  renderScraperTemplate,
  type ScraperMacroContext,
} from "./scraper-macros";

export { sanitizeAppHref } from "./safe-href";

export {
  parsePageParam,
  parsePageSizeParam,
  SteamId64Schema,
} from "./pagination";

export {
  QMONITOR_CLIENT_ID,
  QMONITOR_REDIRECT_URI,
  QMONITOR_SCOPE,
  QmonitorSessionWebhookSchema,
  QmonitorAuthorizeQuerySchema,
  QmonitorTokenRequestSchema,
  QmonitorTokenAuthorizationCodeSchema,
  QmonitorTokenRefreshSchema,
  QmonitorRevokeSchema,
  QmonitorApproveSchema,
  QmonitorHealthSchema,
  QmonitorHealthFeSchema,
  QmonitorHealthBeSchema,
  PlaySessionGameSchema,
  PlaySessionItemSchema,
  PlaySessionPageSchema,
  PlaySessionAssignSchema,
  PlaySessionAssignResultSchema,
  PlaySessionSimilarSchema,
  PlaySessionGameSuggestItemSchema,
  PlaySessionGameSuggestPageSchema,
  PlaySessionDeleteResultSchema,
  PlaySessionDayBucketSchema,
  PlaySessionTopGameSchema,
  PlaySessionStatsSchema,
  PLAY_SESSION_STATS_DAY_OPTIONS,
  PlaySessionStatsDaysSchema,
  PlaySessionWindowTotalsSchema,
  type PlaySessionStatsDays,
  type PlaySessionWindowTotals,
  type QmonitorSessionWebhook,
  type QmonitorAuthorizeQuery,
  type QmonitorTokenRequest,
  type QmonitorRevoke,
  type QmonitorApprove,
  type QmonitorHealth,
  type PlaySessionGame,
  type PlaySessionItem,
  type PlaySessionPage,
  type PlaySessionAssign,
  type PlaySessionAssignResult,
  type PlaySessionSimilar,
  type PlaySessionGameSuggestItem,
  type PlaySessionGameSuggestPage,
  type PlaySessionDeleteResult,
  type PlaySessionDayBucket,
  type PlaySessionTopGame,
  type PlaySessionStats,
} from "./qmonitor";

export * from "./music-scrobbler";
export * from "./feature-flags";
export * from "./demo";

// Server-only crypto helpers: import from `@questorylabs/shared/session`
// or `@questorylabs/shared/oauth-state` — never from this browser-safe barrel.

export const QmonitorDeviceSchema = z.object({
  id: z.string(),
  label: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
  createdAt: z.string(),
  revokedAt: z.string().nullable(),
});
export type QmonitorDevice = z.infer<typeof QmonitorDeviceSchema>;

export const QmonitorDeviceListSchema = z.object({
  devices: z.array(QmonitorDeviceSchema),
});
export type QmonitorDeviceList = z.infer<typeof QmonitorDeviceListSchema>;

export const ConnectionsOverviewSchema = z.object({
  accounts: z.array(
    z.object({
      provider: z.string(),
      externalId: z.string(),
      displayName: z.string().nullable(),
      linkedAt: z.string(),
    }),
  ),
  sources: z.array(
    z.object({
      id: z.string(),
      domain: z.string(),
      provider: z.string(),
      status: z.string().nullable(),
      lastSyncedAt: z.string().nullable(),
    }),
  ),
  apiKeys: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      tokenPrefix: z.string(),
      label: z.string().nullable(),
      lastUsedAt: z.string().nullable(),
    }),
  ),
  qmonitorDeviceCount: z.number(),
  lastSyncedAt: z.string().nullable(),
});
export type ConnectionsOverview = z.infer<typeof ConnectionsOverviewSchema>;

export const UserSyncResponseSchema = z.object({
  queued: z.boolean(),
  retryAfterSec: z.number().optional(),
});
export type UserSyncResponse = z.infer<typeof UserSyncResponseSchema>;

export const NavCountsSchema = z.object({
  library: z.number(),
  wishlist: z.number(),
  musicListens: z.number(),
  watchTitles: z.number(),
  readTitles: z.number(),
  activeGoals: z.number(),
  connectedSources: z.number(),
});
export type NavCounts = z.infer<typeof NavCountsSchema>;
