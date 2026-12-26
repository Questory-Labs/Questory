"use client";

import { ScrobblerConnectionCard } from "./components/ScrobblerConnectionCard";
import { MultiScrobblerCard } from "./components/MultiScrobblerCard";
import { StreamingConnectionCard } from "./components/StreamingConnectionCard";
import { MusicSectionHeading } from "./components/MusicSourceCard";
import { HistoryImportSection } from "./components/HistoryImportSection";
import type { MusicSettingsViewProps } from "./music.settings.types";

export const MusicSettingsView = (props: Record<string, unknown>) => {
  const view = props as MusicSettingsViewProps;
  const showScrobbler = view.showScrobbler !== false;
  const showStreaming = view.showStreaming !== false;
  const showIngest = view.showListenbrainzIngest !== false;
  const showImports = view.showMusicImports !== false;
  const showLive = showScrobbler || showStreaming || showIngest;

  return (
    <>
      <p className="mb-6 text-sm text-[var(--muted)]">
        Connect one scrobbler (Last.fm, Libre.fm, ListenBrainz, or a compatible server) to import or forward listens, and Spotify alongside it, or point multi-scrobbler at the ListenBrainz ingest API. Importing from a connected account and ListenBrainz ingest cannot run at the same time; forward-only works alongside ingest.
      </p>

      {view.scrobblerFlash?.ok ? (
        <p className="mb-4 text-sm text-[var(--accent)]">{view.scrobblerFlash.text}</p>
      ) : null}
      {view.scrobblerFlash && !view.scrobblerFlash.ok ? (
        <p className="mb-4 text-sm text-[var(--danger)]" role="alert">
          {view.scrobblerFlash.text}
        </p>
      ) : null}

      {showLive ? (
        <section className="mb-10">
          <MusicSectionHeading
            eyebrow="Live"
            title="Live sources"
            description="One streaming service and one native scrobbler, or ListenBrainz-compatible ingest from multi-scrobbler."
          />

          <div className="grid gap-4 md:grid-cols-2">
            {showStreaming ? <StreamingConnectionCard /> : null}
            {showScrobbler ? <ScrobblerConnectionCard /> : null}
            {showIngest ? (
              <MultiScrobblerCard
                active={view.ingestActive}
                nativeLocked={view.nativeLocked}
              />
            ) : null}
          </div>
        </section>
      ) : null}

      {showImports ? (
        <HistoryImportSection
          fileName={view.fileName}
          message={view.message}
          jobId={view.jobId}
          job={view.job}
          restoring={view.restoring}
          dragging={view.dragging}
          busy={view.busy}
          failed={view.failed}
          showProgress={view.showProgress}
          inputRef={view.inputRef}
          onInputChange={view.onInputChange}
          onDrop={view.onDrop}
          setDragging={view.setDragging}
        />
      ) : null}
    </>
  );
};
