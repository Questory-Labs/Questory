export const FRIEND_CODE_ATTEMPTS = 5;
export const FRIEND_CODE_REGENERATE_LIMIT = { max: 10, windowSeconds: 3600 } as const;
export const FRIEND_REQUEST_LIMIT = { max: 30, windowSeconds: 3600 } as const;
export const RECOMMENDATION_LIMIT = { max: 30, windowSeconds: 86_400 } as const;
export const REQUEST_NOTIFY_LOCK_SECONDS = 86_400;
export const PENDING_REQUEST_CAP = 50;
export const REQUEST_LIST_LIMIT = 100;
export const SUGGESTION_LIMIT = 50;
export const STEAM_FRIEND_LIMIT = 2_000;

export const SOCIAL_FRIENDS_PAGE_SIZE = 20;
export const SOCIAL_FRIENDS_PAGE_MAX = 50;

export const STATS_TTL_SECONDS = 600;
export const STATS_ITEM_LIMIT = 500;
export const STATS_QUERY_LIMIT = 50_000;
export const STATS_YEAR_DAYS = 365;
export const QUERY_CHUNK = 500;

export const ACTIVITY_TTL_SECONDS = 60;
export const ACTIVITY_MAX_AGE_MS = 30 * 86_400_000;
export const PLAYING_NOW_FRESH_MS = 10 * 60_000;
export const STEAM_PRESENCE_FRESH_MS = 30 * 60_000;

export const PROFILE_TOP_ITEMS = 3;
export const PROFILE_WISHLIST_ITEMS = 3;
export const PROFILE_COMMON_ITEMS = 3;
export const FAVORITE_RANK = 25;
export const WISHLIST_QUERY_LIMIT = 1_000;

export const COMPARE_ITEMS = 5;
export const UNTRIED_ITEMS = 4;
export const UNTRIED_PER_DOMAIN = 2;
export const UNTRIED_CANDIDATES = 40;

export const CATCH_UP_FRIENDS = 50;
export const CATCH_UP_AWAY_FRIENDS = 20;
export const CATCH_UP_ITEMS = 12;
export const CATCH_UP_FRIENDS_PER_ITEM = 4;
export const CATCH_UP_TITLES = 200;
export const CATCH_UP_RECOMMENDATIONS = 20;
export const AWAY_FACTS = 2;
export const AWAY_FIRST_DAYS = 7;
export const AWAY_MAX_DAYS = 30;
export const AWAY_ROLL_MS = 6 * 3_600_000;

export const MUSIC_MINUTES_PER_PLAY = 3.5;
export const READ_MINUTES_PER_CHAPTER = 5;
export const DEFAULT_EPISODE_MINUTES = 40;
export const DEFAULT_MOVIE_MINUTES = 110;
export const DAY_LEVEL_MINUTES = [0, 60, 120, 240] as const;
