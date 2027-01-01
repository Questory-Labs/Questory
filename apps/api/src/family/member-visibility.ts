import type { PrivacyService } from "../privacy/privacy.service";

export async function hideUndiscoverableUsers<T extends { userId: string | null }>(
  privacy: PrivacyService,
  viewerId: string,
  members: T[],
): Promise<T[]> {
  const discoverable = await privacy.discoverableUserIds(members.map((m) => m.userId));
  return members.map((m) =>
    m.userId === viewerId || (m.userId && discoverable.has(m.userId)) ? m : { ...m, userId: null },
  );
}
