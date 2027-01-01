import { z } from "zod";

export const PRIVACY_SECTIONS = [
  "games",
  "music",
  "watch",
  "read",
  "wishlist",
  "activity",
] as const;
export const PrivacySectionSchema = z.enum(PRIVACY_SECTIONS);
export type PrivacySection = z.infer<typeof PrivacySectionSchema>;

export const PRIVACY_AUDIENCES = ["private", "friends", "link"] as const;
export const PrivacyAudienceSchema = z.enum(PRIVACY_AUDIENCES);
export type PrivacyAudience = z.infer<typeof PrivacyAudienceSchema>;

export const DEFAULT_PRIVACY_AUDIENCE: PrivacyAudience = "friends";

export const PrivacyAudiencesSchema = z.object({
  games: PrivacyAudienceSchema,
  music: PrivacyAudienceSchema,
  watch: PrivacyAudienceSchema,
  read: PrivacyAudienceSchema,
  wishlist: PrivacyAudienceSchema,
  activity: PrivacyAudienceSchema,
});
export type PrivacyAudiences = z.infer<typeof PrivacyAudiencesSchema>;

export const ACCOUNT_EMAIL_TYPES = [
  "friend-request",
  "friend-accepted",
  "friend-recommendation",
  "deal",
  "monthly-recap",
  "goal-completed",
  "sync-failed",
] as const;
export const AccountEmailTypeSchema = z.enum(ACCOUNT_EMAIL_TYPES);
export type AccountEmailType = z.infer<typeof AccountEmailTypeSchema>;

export const AccountEmailSettingsSchema = z.object({
  address: z.string().nullable(),
  /** Why no email can be sent, or null when email works. */
  unavailable: z.enum(["no-smtp", "no-address", "disabled"]).nullable(),
  confirmed: z.boolean(),
  error: z.string().nullable(),
  types: z.array(AccountEmailTypeSchema),
});
export type AccountEmailSettings = z.infer<typeof AccountEmailSettingsSchema>;

export const PrivacySettingsSchema = z.object({
  audiences: PrivacyAudiencesSchema,
  steamDiscoverable: z.boolean(),
  allowRequests: z.boolean(),
  profileLinkEnabled: z.boolean(),
  email: AccountEmailSettingsSchema,
});
export type PrivacySettings = z.infer<typeof PrivacySettingsSchema>;

export const PrivacyUpdateSchema = z
  .object({
    audiences: PrivacyAudiencesSchema.partial().strict().optional(),
    steamDiscoverable: z.boolean().optional(),
    allowRequests: z.boolean().optional(),
    profileLinkEnabled: z.boolean().optional(),
    emailTypes: z.array(AccountEmailTypeSchema).max(ACCOUNT_EMAIL_TYPES.length).optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((value) => value !== undefined), {
    message: "Nothing to update",
  });
export type PrivacyUpdate = z.infer<typeof PrivacyUpdateSchema>;

export type PrivacyViewer = "friend" | "link";

export const audienceAllows = (
  audience: PrivacyAudience,
  viewer: PrivacyViewer,
): boolean => audience === "link" || (audience === "friends" && viewer === "friend");
