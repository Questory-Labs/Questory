import { Injectable } from "@nestjs/common";
import {
  audienceAllows,
  DEFAULT_PRIVACY_AUDIENCE,
  PRIVACY_SECTIONS,
  PrivacyAudienceSchema,
  SOCIAL_DOMAINS,
  type PrivacyAudiences,
  type PrivacySection,
  type PrivacySettings,
  type PrivacyUpdate,
  type PrivacyViewer,
  type SocialDomain,
} from "@questorylabs/shared";
import { FeatureFlagsService } from "../features/feature-flags.service";
import { AccountEmailService } from "../notifications/account-email.service";
import { PrismaService } from "../prisma/prisma.service";

export type PrivacyRecord = {
  audiences: PrivacyAudiences;
  steamDiscoverable: boolean;
  allowRequests: boolean;
  profileLinkEnabled: boolean;
};

type PrivacyRow = Record<PrivacySection, string> & Omit<PrivacyRecord, "audiences">;

const DEFAULT_RECORD: PrivacyRecord = {
  audiences: {
    games: DEFAULT_PRIVACY_AUDIENCE,
    music: DEFAULT_PRIVACY_AUDIENCE,
    watch: DEFAULT_PRIVACY_AUDIENCE,
    read: DEFAULT_PRIVACY_AUDIENCE,
    wishlist: DEFAULT_PRIVACY_AUDIENCE,
    activity: DEFAULT_PRIVACY_AUDIENCE,
  },
  steamDiscoverable: true,
  allowRequests: true,
  profileLinkEnabled: true,
};

const toRecord = (row: PrivacyRow | null | undefined): PrivacyRecord => {
  if (!row) return DEFAULT_RECORD;
  const audiences = { ...DEFAULT_RECORD.audiences };
  for (const section of PRIVACY_SECTIONS) {
    const parsed = PrivacyAudienceSchema.safeParse(row[section]);
    audiences[section] = parsed.success ? parsed.data : "private";
  }
  return {
    audiences,
    steamDiscoverable: row.steamDiscoverable,
    allowRequests: row.allowRequests,
    profileLinkEnabled: row.profileLinkEnabled,
  };
};

@Injectable()
export class PrivacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly email: AccountEmailService,
  ) {}

  async get(userId: string): Promise<PrivacyRecord> {
    return toRecord(await this.prisma.userPrivacy.findUnique({ where: { userId } }));
  }

  async getMany(userIds: string[]): Promise<Map<string, PrivacyRecord>> {
    const ids = [...new Set(userIds)];
    const rows = ids.length
      ? await this.prisma.userPrivacy.findMany({ where: { userId: { in: ids } } })
      : [];
    const byUser = new Map(rows.map((row) => [row.userId, row]));
    return new Map(ids.map((id) => [id, toRecord(byUser.get(id))]));
  }

  async visibleSections(
    record: PrivacyRecord,
    viewer: PrivacyViewer | "self",
  ): Promise<Set<PrivacySection>> {
    const enabled = new Set<PrivacySection>(["wishlist", "activity", ...(await this.enabledDomains())]);
    return new Set(
      PRIVACY_SECTIONS.filter(
        (section) =>
          enabled.has(section) &&
          (viewer === "self" || audienceAllows(record.audiences[section], viewer)),
      ),
    );
  }

  async enabledDomains(): Promise<SocialDomain[]> {
    const flags = await Promise.all(
      SOCIAL_DOMAINS.map((domain) =>
        domain === "games" ? true : this.flags.isDomainEnabled(domain),
      ),
    );
    return SOCIAL_DOMAINS.filter((_, i) => flags[i]);
  }

  async isPrivate(userId: string, section: PrivacySection): Promise<boolean> {
    return (await this.get(userId)).audiences[section] === "private";
  }

  async discoverableUserIds(userIds: (string | null)[]): Promise<Set<string>> {
    const records = await this.getMany(userIds.filter((id): id is string => id != null));
    return new Set([...records].filter(([, r]) => r.steamDiscoverable).map(([id]) => id));
  }

  async settings(userId: string): Promise<PrivacySettings> {
    const [record, email] = await Promise.all([this.get(userId), this.email.settings(userId)]);
    return { ...record, email };
  }

  async update(userId: string, input: PrivacyUpdate): Promise<PrivacySettings> {
    const { audiences, emailTypes, ...switches } = input;
    if (emailTypes) await this.email.setTypes(userId, emailTypes);
    const data = { ...audiences, ...switches };
    if (Object.keys(data).length > 0) {
      await this.prisma.userPrivacy.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      });
    }
    return this.settings(userId);
  }

  async resendEmail(userId: string): Promise<PrivacySettings> {
    await this.email.resend(userId);
    return this.settings(userId);
  }
}
