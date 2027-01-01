import { sanitizeAppHref } from "@questorylabs/shared";

const DEFAULT_NEXT_PATH = "/dashboard";
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export const safeNextPath = (raw: string | null): string => {
  if (!raw) return DEFAULT_NEXT_PATH;
  const decoded = (() => {
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  })();
  if (CONTROL_CHARS.test(decoded)) return DEFAULT_NEXT_PATH;
  const cleaned = sanitizeAppHref(decoded);
  return cleaned || DEFAULT_NEXT_PATH;
};

export const withNextPath = (href: string, nextPath: string): string =>
  nextPath === DEFAULT_NEXT_PATH ? href : `${href}?next=${encodeURIComponent(nextPath)}`;
