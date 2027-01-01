import type { PrivacyAudiences } from "@questorylabs/shared";
import type { PrivacyRecord, PrivacyService } from "../../src/privacy/privacy.service";
import { PrivacyService as RealPrivacyService } from "../../src/privacy/privacy.service";

type Overrides = Partial<Omit<PrivacyRecord, "audiences">> & {
  audiences?: Partial<PrivacyAudiences>;
};

export const OPEN_AUDIENCES: PrivacyAudiences = {
  games: "friends",
  music: "friends",
  watch: "friends",
  read: "friends",
  wishlist: "friends",
  activity: "friends",
};

export const privacyFor = (byUser: Record<string, Overrides> = {}): PrivacyService => {
  const rows = Object.entries(byUser).map(([userId, { audiences, ...rest }]) => ({
    userId,
    ...OPEN_AUDIENCES,
    ...audiences,
    steamDiscoverable: true,
    allowRequests: true,
    profileLinkEnabled: true,
    ...rest,
  }));
  const prisma = {
    userPrivacy: {
      findUnique: async ({ where }: { where: { userId: string } }) =>
        rows.find((row) => row.userId === where.userId) ?? null,
      findMany: async ({ where }: { where: { userId: { in: string[] } } }) =>
        rows.filter((row) => where.userId.in.includes(row.userId)),
    },
  };
  const flags = { isDomainEnabled: async () => true };
  return new RealPrivacyService(prisma as never, flags as never, {} as never);
};

export const openPrivacy = (): PrivacyService => privacyFor();
