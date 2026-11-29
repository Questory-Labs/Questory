"use client";

import { isDemoModeActive, notifyDemoBlocked } from "@/lib/demo-mode";
import { useAction, useStore } from "@questorylabs/qhttp/react";
import {
  SCROBBLER_PROVIDER_LABELS,
  isAudioscrobblerProvider,
  type ScrobblerConnectProvider,
  type ScrobblerMode,
} from "@questorylabs/shared";
import { useState } from "react";
import { Button } from "@/components/ui";
import { musicFetch } from "@/lib/music";
import {
  SCROBBLER_MODE_OPTIONS,
  SCROBBLER_PROVIDER_BLURBS,
  SCROBBLER_STATUS_ID,
} from "../music.settings.constants";
import { ScrobblerModePicker } from "./ScrobblerModePicker";

type Fields = {
  apiUrl: string;
  authUrl: string;
  apiKey: string;
  apiSecret: string;
  token: string;
  baseUrl: string;
};

const EMPTY_FIELDS: Fields = {
  apiUrl: "",
  authUrl: "",
  apiKey: "",
  apiSecret: "",
  token: "",
  baseUrl: "",
};

const trimmed = (value: string) => value.trim() || undefined;

export const scrobblerConnectBody = (
  provider: ScrobblerConnectProvider,
  mode: ScrobblerMode,
  fields: Fields,
): Record<string, unknown> => {
  if (provider === "lastfm_custom") {
    return {
      mode,
      apiUrl: trimmed(fields.apiUrl),
      authUrl: trimmed(fields.authUrl),
      apiKey: trimmed(fields.apiKey),
      apiSecret: trimmed(fields.apiSecret),
    };
  }
  if (provider === "listenbrainz") return { mode, token: trimmed(fields.token) };
  if (provider === "listenbrainz_custom") {
    return { mode, token: trimmed(fields.token), baseUrl: trimmed(fields.baseUrl) };
  }
  return { mode };
};

const formReady = (provider: ScrobblerConnectProvider, fields: Fields) => {
  if (provider === "lastfm_custom") {
    return Boolean(fields.apiUrl.trim() && fields.apiKey.trim() && fields.apiSecret.trim());
  }
  if (provider === "listenbrainz") return Boolean(fields.token.trim());
  if (provider === "listenbrainz_custom") {
    return Boolean(fields.token.trim() && fields.baseUrl.trim());
  }
  return true;
};

export const ScrobblerConnectForm = ({
  providers,
  fixedMode,
}: {
  providers: ScrobblerConnectProvider[];
  fixedMode?: ScrobblerMode;
}) => {
  const store = useStore();
  const [provider, setProvider] = useState<ScrobblerConnectProvider>(providers[0]);
  const [pickedMode, setMode] = useState<ScrobblerMode>(SCROBBLER_MODE_OPTIONS[0].value);
  const mode = fixedMode ?? pickedMode;
  const [fields, setFields] = useState<Fields>(EMPTY_FIELDS);
  const [error, setError] = useState<string | null>(null);
  const label = SCROBBLER_PROVIDER_LABELS[provider];
  const webAuth = isAudioscrobblerProvider(provider);

  const connect = useAction({
    run: async () => {
      const body = JSON.stringify(scrobblerConnectBody(provider, mode, fields));
      if (webAuth) {
        const { url } = await musicFetch<{ url: string }>(
          `/scrobbler/${provider}/authorize`,
          { method: "POST", body },
        );
        window.location.href = url;
        return;
      }
      await musicFetch(`/scrobbler/${provider}/connect`, { method: "POST", body });
    },
    onSuccess: () => {
      setError(null);
      if (webAuth) return;
      setFields(EMPTY_FIELDS);
      void store.touch(SCROBBLER_STATUS_ID);
      void store.touch(["api-keys-identity"]);
    },
    onError: (err) => setError(err.message || `Could not connect ${label}`),
  });

  const field = (key: keyof Fields, text: string, type = "text", required = true) => (
    <input
      type={type}
      aria-label={text}
      placeholder={required ? text : `${text} (optional)`}
      className="field min-w-0 flex-[1_1_220px]"
      value={fields[key]}
      onChange={(e) => {
        setError(null);
        setFields((prev) => ({ ...prev, [key]: e.target.value }));
      }}
      autoComplete="off"
    />
  );

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (isDemoModeActive()) {
          notifyDemoBlocked();
          return;
        }
        setError(null);
        connect.submit();
      }}
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="Scrobbler provider">
        {providers.map((option) => (
          <Button
            key={option}
            type="button"
            variant={option === provider ? "primary" : "secondary"}
            aria-pressed={option === provider}
            onClick={() => {
              setProvider(option);
              setError(null);
            }}
          >
            {SCROBBLER_PROVIDER_LABELS[option]}
          </Button>
        ))}
      </div>
      <p className="text-sm text-[var(--muted)]">{SCROBBLER_PROVIDER_BLURBS[provider]}</p>
      {provider === "lastfm_custom" ? (
        <div className="flex flex-wrap gap-2">
          {field("apiUrl", "API URL", "url")}
          {field("authUrl", "Auth URL", "url", false)}
          {field("apiKey", "API key")}
          {field("apiSecret", "API secret", "password")}
        </div>
      ) : null}
      {provider === "listenbrainz_custom" ? (
        <div className="flex flex-wrap gap-2">{field("baseUrl", "Server URL", "url")}</div>
      ) : null}
      {provider === "listenbrainz" || provider === "listenbrainz_custom" ? (
        <div className="flex flex-wrap gap-2">{field("token", "User token", "password")}</div>
      ) : null}
      {fixedMode ? null : <ScrobblerModePicker value={mode} onChange={setMode} />}
      <div>
        <Button
          type="submit"
          variant="secondary"
          disabled={connect.busy || !formReady(provider, fields)}
        >
          {connect.busy ? "Connecting…" : `Connect ${label}`}
        </Button>
      </div>
      {error ? (
        <p className="text-sm text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
};
