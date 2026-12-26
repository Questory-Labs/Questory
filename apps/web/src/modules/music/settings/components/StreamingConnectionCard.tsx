"use client";

import { isDemoModeActive, notifyDemoBlocked } from "@/lib/demo-mode";
import { useAction, useResource, useStore } from "@questorylabs/qhttp/react";
import type { MusicScrobblerStatus } from "@questorylabs/shared";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { musicFetch } from "@/lib/music";
import { SCROBBLER_STATUS_ID, SPOTIFY_DASHBOARD_URL } from "../music.settings.constants";
import { formatWhen } from "../music.settings.utils";
import { MusicSourceCard, MusicStatusPill } from "./MusicSourceCard";

export const StreamingConnectionCard = () => {
  const store = useStore();
  const [clientId, setClientId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const status = useResource({
    id: SCROBBLER_STATUS_ID,
    load: () => musicFetch<MusicScrobblerStatus>("/scrobbler/status"),
  });

  const refresh = () => {
    setError(null);
    void store.touch(SCROBBLER_STATUS_ID);
    void store.touch(["api-keys-identity"]);
  };

  const connect = useAction({
    run: async (id: string | undefined) => {
      const { url } = await musicFetch<{ url: string }>("/scrobbler/streaming/spotify/authorize", {
        method: "POST",
        body: JSON.stringify({ clientId: id }),
      });
      window.location.href = url;
    },
    onError: (err) => setError(err.message || "Could not connect Spotify"),
  });

  const changeForward = useAction({
    run: (forward: boolean) =>
      musicFetch("/scrobbler/streaming", { method: "PATCH", body: JSON.stringify({ forward }) }),
    onSuccess: refresh,
    onError: (err) => setError(err.message || "Could not change forwarding"),
  });

  const disconnect = useAction({
    run: () => musicFetch("/scrobbler/streaming", { method: "DELETE" }),
    onSuccess: () => {
      setConfirmDisconnect(false);
      refresh();
    },
    onError: (err) => {
      setConfirmDisconnect(false);
      setError(err.message || "Could not disconnect Spotify");
    },
  });

  const unlessDemo = (action: () => void) => {
    if (isDemoModeActive()) {
      notifyDemoBlocked();
      return;
    }
    setError(null);
    action();
  };

  const streaming = status.value?.streaming ?? null;
  const spotify = status.value?.streamingProviders?.spotify;
  const available = spotify?.configured === true && spotify.enabled;

  if (status.failed || (!streaming && !available)) return null;

  const alert = error ? (
    <p className="mt-3 text-sm text-[var(--danger)]" role="alert">
      {error}
    </p>
  ) : null;

  if (!streaming) {
    return (
      <MusicSourceCard
        label="Streaming"
        title="Spotify"
        blurb="Import your Spotify plays with your own free Spotify app. The app owner needs Spotify Premium."
        status={<MusicStatusPill tone="idle">Connect</MusicStatusPill>}
      >
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            unlessDemo(() => connect.submit(clientId.trim()));
          }}
        >
          <ol className="list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
            <li>
              Create an app in the{" "}
              <a
                href={SPOTIFY_DASHBOARD_URL}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                Spotify developer dashboard
              </a>{" "}
              and select Web API.
            </li>
            <li>
              Add this redirect URI: <code className="break-all">{spotify?.redirectUri}</code>
            </li>
            <li>Paste the app&apos;s Client ID below. No client secret is needed.</li>
          </ol>
          <input
            type="text"
            aria-label="Spotify Client ID"
            placeholder="Client ID"
            className="field"
            autoComplete="off"
            value={clientId}
            onChange={(e) => {
              setError(null);
              setClientId(e.target.value);
            }}
          />
          <div>
            <Button
              type="submit"
              variant="secondary"
              disabled={connect.busy || !clientId.trim()}
            >
              {connect.busy ? "Connecting…" : "Connect Spotify"}
            </Button>
          </div>
        </form>
        {alert}
      </MusicSourceCard>
    );
  }

  const expired = streaming.lastError === "auth_failed";

  return (
    <>
      <MusicSourceCard
        label="Streaming"
        title="Spotify"
        blurb={`Connected as ${streaming.username ?? "Spotify"} · last sync ${formatWhen(streaming.lastSyncedAt)}. ListenBrainz ingest is disabled while this imports.`}
        status={
          <MusicStatusPill tone={streaming.lastError ? "warn" : "ok"}>
            {expired ? "Reconnect" : streaming.lastError ? "Attention" : "Connected"}
          </MusicStatusPill>
        }
      >
        {streaming.lastError ? (
          <p className="mb-3 text-sm text-[var(--danger)]" role="alert">
            {expired
              ? "Spotify session expired. Spotify requires signing in again every 6 months."
              : streaming.lastError}
          </p>
        ) : null}
        <label className="mb-3 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={streaming.forward}
            disabled={changeForward.busy}
            onChange={(e) => {
              const next = e.target.checked;
              unlessDemo(() => changeForward.submit(next));
            }}
          />
          <span>
            Forward Spotify plays to my scrobbler
            <span className="block text-xs text-[var(--muted)]">
              Needs a scrobbler in Forward or Both mode. Leave this off if Spotify already
              scrobbles there, or plays will be counted twice.
            </span>
          </span>
        </label>
        <div className="flex flex-wrap gap-2">
          {expired && available ? (
            <Button
              variant="secondary"
              disabled={connect.busy}
              onClick={() => unlessDemo(() => connect.submit(undefined))}
            >
              Reconnect
            </Button>
          ) : null}
          <Button variant="ghost-danger" onClick={() => setConfirmDisconnect(true)}>
            Disconnect
          </Button>
        </div>
        {alert}
      </MusicSourceCard>

      <Dialog
        open={confirmDisconnect}
        onClose={() => setConfirmDisconnect(false)}
        title="Disconnect Spotify?"
      >
        <p className="text-sm text-[var(--muted)]">
          Importing stops. Plays already imported are kept.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDisconnect(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={disconnect.busy}
            onClick={() => unlessDemo(() => disconnect.submit())}
          >
            {disconnect.busy ? "Disconnecting…" : "Disconnect"}
          </Button>
        </div>
      </Dialog>
    </>
  );
};
