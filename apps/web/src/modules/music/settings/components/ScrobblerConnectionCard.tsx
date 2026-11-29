"use client";

import { isDemoModeActive, notifyDemoBlocked } from "@/lib/demo-mode";
import { useAction, useResource, useStore } from "@questorylabs/qhttp/react";
import {
  SCROBBLER_CONNECT_PROVIDERS,
  SCROBBLER_PROVIDER_LABELS,
  modeForwards,
  modeImports,
  type MusicScrobblerStatus,
  type ScrobblerConnectionStatus,
  type ScrobblerMode,
} from "@questorylabs/shared";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { musicFetch } from "@/lib/music";
import { SCROBBLER_STATUS_ID } from "../music.settings.constants";
import { MusicSourceCard, MusicStatusPill } from "./MusicSourceCard";
import { ScrobblerConnectForm } from "./ScrobblerConnectForm";
import { ScrobblerModePicker } from "./ScrobblerModePicker";

const formatWhen = (iso: string | null): string => {
  if (!iso) return "never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "never";
  return date.toLocaleString();
};

const errorText = (label: string, error: string) =>
  error === "auth_failed" ? `${label} session expired. Reconnect to keep scrobbling.` : error;

export const availableScrobblerProviders = (status: MusicScrobblerStatus | undefined) =>
  SCROBBLER_CONNECT_PROVIDERS.filter((provider) => {
    const availability = status?.providers?.[provider];
    return availability?.configured === true && availability.enabled === true;
  });

const connectedBlurb = (active: ScrobblerConnectionStatus) => {
  const parts = [`Connected as ${active.username ?? SCROBBLER_PROVIDER_LABELS[active.provider]}`];
  if (active.baseUrl) parts.push(active.baseUrl);
  if (modeImports(active.mode)) parts.push(`last sync ${formatWhen(active.lastSyncedAt)}`);
  if (modeForwards(active.mode)) {
    parts.push(`last forward ${formatWhen(active.lastForwardedAt)}`);
    if (active.pendingForwards > 0) parts.push(`${active.pendingForwards} queued`);
  }
  return parts.join(" · ");
};

const ingestNote = (mode: ScrobblerMode) =>
  modeImports(mode)
    ? "ListenBrainz ingest is disabled while this imports."
    : "ListenBrainz ingest stays available in forward-only mode.";

export const ScrobblerConnectionCard = () => {
  const store = useStore();
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [modeError, setModeError] = useState<string | null>(null);

  const status = useResource({
    id: SCROBBLER_STATUS_ID,
    load: () => musicFetch<MusicScrobblerStatus>("/scrobbler/status"),
  });

  const refresh = () => {
    void store.touch(SCROBBLER_STATUS_ID);
    void store.touch(["api-keys-identity"]);
  };

  const disconnect = useAction({
    run: () => musicFetch("/scrobbler", { method: "DELETE" }),
    onSuccess: () => {
      setConfirmDisconnect(false);
      refresh();
    },
  });

  const changeMode = useAction({
    run: (mode: ScrobblerMode) =>
      musicFetch("/scrobbler/mode", { method: "PATCH", body: JSON.stringify({ mode }) }),
    onSuccess: () => {
      setModeError(null);
      refresh();
    },
    onError: (err) => setModeError(err.message || "Could not change mode"),
  });

  const active = status.value?.active ?? null;
  const providers = availableScrobblerProviders(status.value);

  if (!status.failed && (status.empty || (!active && providers.length === 0))) {
    return null;
  }

  if (status.failed || !status.value) {
    return (
      <MusicSourceCard
        label="Native"
        title="Scrobbler"
        blurb="Could not load scrobbler status from the API. Check the API logs (schema push may be needed)."
        status={<MusicStatusPill tone="warn">Unavailable</MusicStatusPill>}
      />
    );
  }

  if (!active) {
    return (
      <MusicSourceCard
        label="Native"
        title="Scrobbler"
        blurb="Connect one scrobbling account. Import polls it for listens; forward sends your Questory listens to it."
        status={<MusicStatusPill tone="idle">Connect</MusicStatusPill>}
      >
        <ScrobblerConnectForm providers={providers} />
      </MusicSourceCard>
    );
  }

  const label = SCROBBLER_PROVIDER_LABELS[active.provider];
  const problem = active.lastError ?? active.forwardError;
  const others = providers.filter((provider) => provider !== active.provider);
  const canReauthorize =
    (active.lastError === "auth_failed" || active.forwardError === "auth_failed") &&
    providers.includes(active.provider);

  return (
    <>
      <MusicSourceCard
        label="Native"
        title={label}
        blurb={`${connectedBlurb(active)}. ${ingestNote(active.mode)}`}
        status={
          <MusicStatusPill tone={problem ? "warn" : "ok"}>
            {problem ? "Reconnect" : "Connected"}
          </MusicStatusPill>
        }
      >
        {active.lastError ? (
          <p className="mb-3 text-sm text-[var(--danger)]" role="alert">
            {errorText(label, active.lastError)}
          </p>
        ) : null}
        {active.forwardError ? (
          <p className="mb-3 text-sm text-[var(--danger)]" role="alert">
            Forwarding paused: {errorText(label, active.forwardError)}
          </p>
        ) : null}
        <div className="mb-3">
          <ScrobblerModePicker
            value={active.mode}
            disabled={changeMode.busy}
            onChange={(mode) => {
              if (mode === active.mode) return;
              if (isDemoModeActive()) {
                notifyDemoBlocked();
                return;
              }
              changeMode.submit(mode);
            }}
          />
          {modeError ? (
            <p className="mt-2 text-sm text-[var(--danger)]" role="alert">
              {modeError}
            </p>
          ) : null}
        </div>
        {canReauthorize && reconnecting ? (
          <div className="mb-3">
            <ScrobblerConnectForm providers={[active.provider]} initialMode={active.mode} />
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {canReauthorize && !reconnecting ? (
            <Button variant="secondary" onClick={() => setReconnecting(true)}>
              Reconnect
            </Button>
          ) : null}
          <Button variant="ghost-danger" onClick={() => setConfirmDisconnect(true)}>
            Disconnect
          </Button>
        </div>
        {others.length ? (
          <p className="mt-3 text-xs text-[var(--muted)]">
            Disconnect {label} first to use {others.map((p) => SCROBBLER_PROVIDER_LABELS[p]).join(", ")}.
          </p>
        ) : null}
      </MusicSourceCard>

      <Dialog
        open={confirmDisconnect}
        onClose={() => setConfirmDisconnect(false)}
        title={`Disconnect ${label}?`}
      >
        <p className="text-sm text-[var(--muted)]">
          Importing and forwarding stop and queued forwards are dropped. ListenBrainz
          ingest keys will work again if you still have one.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDisconnect(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={disconnect.busy}
            onClick={() => {
              if (isDemoModeActive()) {
                notifyDemoBlocked();
                setConfirmDisconnect(false);
                return;
              }
              disconnect.submit();
            }}
          >
            {disconnect.busy ? "Disconnecting…" : "Disconnect"}
          </Button>
        </div>
      </Dialog>
    </>
  );
};
