import { z } from "zod";
import type { FeatureSource } from "./feature-flags";

export const MusicScrobblerProviderSchema = z.enum([
  "lastfm",
  "librefm",
  "lastfm_custom",
  "listenbrainz",
  "listenbrainz_custom",
  "spotify",
]);
export type MusicScrobblerProvider = z.infer<
  typeof MusicScrobblerProviderSchema
>;

export const SCROBBLER_CONNECT_PROVIDERS = [
  "lastfm",
  "librefm",
  "lastfm_custom",
  "listenbrainz",
  "listenbrainz_custom",
] as const;
export const ScrobblerConnectProviderSchema = z.enum(SCROBBLER_CONNECT_PROVIDERS);
export type ScrobblerConnectProvider = z.infer<
  typeof ScrobblerConnectProviderSchema
>;

export const STREAMING_PROVIDERS = ["spotify"] as const;
export const StreamingProviderSchema = z.enum(STREAMING_PROVIDERS);
export type StreamingProvider = z.infer<typeof StreamingProviderSchema>;

export const STREAMING_PROVIDER_FLAGS: Record<StreamingProvider, FeatureSource> = {
  spotify: "spotify",
};

export const STREAMING_PROVIDER_LABELS: Record<StreamingProvider, string> = {
  spotify: "Spotify",
};

export const AUDIOSCROBBLER_PROVIDERS = ["lastfm", "librefm", "lastfm_custom"] as const;
export const LISTENBRAINZ_PROVIDERS = ["listenbrainz", "listenbrainz_custom"] as const;

export function isAudioscrobblerProvider(
  provider: string,
): provider is (typeof AUDIOSCROBBLER_PROVIDERS)[number] {
  return (AUDIOSCROBBLER_PROVIDERS as readonly string[]).includes(provider);
}

export function isListenBrainzProvider(
  provider: string,
): provider is (typeof LISTENBRAINZ_PROVIDERS)[number] {
  return (LISTENBRAINZ_PROVIDERS as readonly string[]).includes(provider);
}

export function isCustomScrobblerProvider(provider: string): boolean {
  return provider === "lastfm_custom" || provider === "listenbrainz_custom";
}

export const SCROBBLER_PROVIDER_FLAGS: Record<ScrobblerConnectProvider, FeatureSource> = {
  lastfm: "lastfm",
  librefm: "librefm",
  lastfm_custom: "customScrobblers",
  listenbrainz: "listenbrainzScrobbler",
  listenbrainz_custom: "customScrobblers",
};

export const SCROBBLER_PROVIDER_LABELS: Record<ScrobblerConnectProvider, string> = {
  lastfm: "Last.fm",
  librefm: "Libre.fm",
  lastfm_custom: "Custom Last.fm-compatible",
  listenbrainz: "ListenBrainz",
  listenbrainz_custom: "Custom ListenBrainz-compatible",
};

export const ScrobblerModeSchema = z.enum(["import", "forward", "both"]);
export type ScrobblerMode = z.infer<typeof ScrobblerModeSchema>;

export function modeImports(mode: string | null | undefined): boolean {
  return mode == null || mode === "import" || mode === "both";
}

export function modeForwards(mode: string | null | undefined): boolean {
  return mode === "forward" || mode === "both";
}

export const MusicScrobblerSourceStatusSchema = z.object({
  configured: z.boolean(),
  connected: z.boolean(),
  username: z.string().nullable(),
  lastSyncedAt: z.string().nullable(),
  lastError: z.string().nullable(),
});
export type MusicScrobblerSourceStatus = z.infer<
  typeof MusicScrobblerSourceStatusSchema
>;

export const ScrobblerConnectionStatusSchema = z.object({
  provider: ScrobblerConnectProviderSchema,
  mode: ScrobblerModeSchema,
  username: z.string().nullable(),
  baseUrl: z.string().nullable(),
  lastSyncedAt: z.string().nullable(),
  lastError: z.string().nullable(),
  forwardError: z.string().nullable(),
  lastForwardedAt: z.string().nullable(),
  pendingForwards: z.number().int().nonnegative(),
});
export type ScrobblerConnectionStatus = z.infer<
  typeof ScrobblerConnectionStatusSchema
>;

export const ScrobblerProviderAvailabilitySchema = z.object({
  configured: z.boolean(),
  enabled: z.boolean(),
});
export type ScrobblerProviderAvailability = z.infer<
  typeof ScrobblerProviderAvailabilitySchema
>;

export const StreamingConnectionStatusSchema = z.object({
  provider: StreamingProviderSchema,
  forward: z.boolean(),
  username: z.string().nullable(),
  lastSyncedAt: z.string().nullable(),
  lastError: z.string().nullable(),
});
export type StreamingConnectionStatus = z.infer<typeof StreamingConnectionStatusSchema>;

export const StreamingProviderAvailabilitySchema = ScrobblerProviderAvailabilitySchema.extend({
  redirectUri: z.string(),
});
export type StreamingProviderAvailability = z.infer<
  typeof StreamingProviderAvailabilitySchema
>;

export const MusicScrobblerStatusSchema = z.object({
  nativeScrobbling: z.boolean(),
  lastfm: MusicScrobblerSourceStatusSchema,
  active: ScrobblerConnectionStatusSchema.nullable(),
  providers: z.record(
    ScrobblerConnectProviderSchema,
    ScrobblerProviderAvailabilitySchema,
  ),
  streaming: StreamingConnectionStatusSchema.nullable(),
  streamingProviders: z.record(StreamingProviderSchema, StreamingProviderAvailabilitySchema),
});
export type MusicScrobblerStatus = z.infer<typeof MusicScrobblerStatusSchema>;

const InstanceUrlSchema = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine((value) => value.startsWith("https://"), "URL must use https");

export const ScrobblerAuthorizeSchema = z.object({
  mode: ScrobblerModeSchema.default("import"),
  apiUrl: InstanceUrlSchema.optional(),
  authUrl: InstanceUrlSchema.optional(),
  apiKey: z.string().trim().min(1).max(128).optional(),
  apiSecret: z.string().trim().min(1).max(128).optional(),
});
export type ScrobblerAuthorize = z.infer<typeof ScrobblerAuthorizeSchema>;

export const ListenBrainzConnectSchema = z.object({
  mode: ScrobblerModeSchema.default("import"),
  token: z.string().trim().min(1).max(200),
  baseUrl: InstanceUrlSchema.optional(),
});
export type ListenBrainzConnect = z.infer<typeof ListenBrainzConnectSchema>;

export const SpotifyAuthorizeSchema = z.object({
  clientId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{32}$/, "Spotify Client ID must be 32 hexadecimal characters")
    .optional(),
});
export type SpotifyAuthorize = z.infer<typeof SpotifyAuthorizeSchema>;

export const StreamingPatchSchema = z.object({ forward: z.boolean() });
export type StreamingPatch = z.infer<typeof StreamingPatchSchema>;

export const ScrobblerModePatchSchema = z.object({
  mode: ScrobblerModeSchema,
});
export type ScrobblerModePatch = z.infer<typeof ScrobblerModePatchSchema>;
