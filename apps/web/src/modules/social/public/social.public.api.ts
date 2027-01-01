import { API_PREFIX, normalizeFriendCode, type SharedProfile } from "@questorylabs/shared";
import { getApiUrl } from "@/lib/runtime-env";

const LOOKUP_TIMEOUT_MS = 10_000;

export const loadSharedProfile = async (rawCode: string): Promise<SharedProfile | null> => {
  const code = normalizeFriendCode(rawCode);
  if (!code) return null;
  const res = await fetch(`${getApiUrl()}${API_PREFIX}/share/profile/${code}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Profile lookup failed (${res.status})`);
  return (await res.json()) as SharedProfile;
};
