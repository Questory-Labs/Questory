import type { SocialItem } from "@questorylabs/shared";
import { STATS_ITEM_LIMIT } from "../social.constants";

const RATING_MAX = 10;
const HALF_SCALE_SOURCE_RE = /^(manual|letterboxd)/;

export const normalizeRating = (rating: number | null, source: string): number | null => {
  if (rating == null || rating <= 0) return null;
  const scaled = HALF_SCALE_SOURCE_RE.test(source) ? rating * 2 : rating;
  return Math.min(RATING_MAX, Math.round(scaled * 10) / 10);
};

export const dayKey = (at: Date): string => at.toISOString().slice(0, 10);

export const addTo = <K>(map: Map<K, number>, key: K, value: number): void => {
  map.set(key, (map.get(key) ?? 0) + value);
};

export const rankItems = (
  items: SocialItem[],
  weight: (item: SocialItem) => number = (item) => item.value,
): SocialItem[] =>
  items
    .filter((item) => item.value > 0 || item.rating != null)
    .sort((a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name))
    .slice(0, STATS_ITEM_LIMIT);
