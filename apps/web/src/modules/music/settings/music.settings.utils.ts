import {
  SCROBBLER_PROVIDER_LABELS,
  ScrobblerConnectProviderSchema,
} from "@questorylabs/shared";
import { sourcesFlashReason } from "@/modules/media/sources/media.sources.utils";

export type ScrobblerFlash = { ok: boolean; text: string };
export const isMusicImportFile = (file: File) => {
  const lower = file.name.toLowerCase();
  return (
    lower.endsWith(".db") ||
    lower.endsWith(".sqlite") ||
    lower.endsWith(".sqlite3") ||
    lower.endsWith(".json") ||
    lower.endsWith(".zip") ||
    file.type === "application/json" ||
    file.type === "application/zip" ||
    file.type === "application/x-sqlite3" ||
    file.type === "application/vnd.sqlite3"
  );
};

const reasonText = (params: URLSearchParams) => {
  const reason = sourcesFlashReason(params.get("reason"));
  return reason ? `: ${reason}` : "";
};

export const scrobblerFlashFromParams = (params: URLSearchParams): ScrobblerFlash | null => {
  const legacy = params.get("lastfm");
  const result = params.get("scrobbler") ?? legacy;
  if (result !== "connected" && result !== "error") return null;
  const parsed = ScrobblerConnectProviderSchema.safeParse(
    params.get("scrobbler") ? params.get("provider") : "lastfm",
  );
  const label = parsed.success ? SCROBBLER_PROVIDER_LABELS[parsed.data] : "scrobbler";
  if (result === "connected") return { ok: true, text: `${label} connected.` };
  return { ok: false, text: `Could not connect ${label}${reasonText(params)}.` };
};
