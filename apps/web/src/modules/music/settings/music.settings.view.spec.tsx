import { cleanup, render, screen } from "@testing-library/react";
import { ResourceProvider, ResourceStore } from "@questorylabs/qhttp/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRef } from "react";
import { mockResource } from "@/test/resource-mock";
import { MusicSettingsView } from "./music.settings.view";
import type {
  IdentityResponse,
  MusicSettingsViewProps,
} from "./music.settings.types";

vi.mock("@/lib/api", () => ({
  api: vi.fn().mockResolvedValue({ keys: [] }),
}));

vi.mock("@/lib/music", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/music")>();
  return {
    ...actual,
    musicFetch: vi.fn().mockResolvedValue({
      nativeScrobbling: false,
      lastfm: { configured: false, connected: false, username: null, lastSyncedAt: null, lastError: null },
      active: null,
      providers: {},
    }),
  };
});

const baseProps = (): MusicSettingsViewProps => ({
  identity: mockResource<IdentityResponse>({
    empty: false,
    failed: false,
    value: {
      steamId: null,
      listenbrainzUsername: null,
      keys: [],
    },
  }),
  ingestActive: false,
  nativeLocked: false,
  scrobblerFlash: null,
  showScrobbler: true,
  showStreaming: true,
  showListenbrainzIngest: true,
  showMusicImports: true,
  fileName: null,
  message: null,
  jobId: null,
  job: null,
  restoring: false,
  dragging: false,
  busy: false,
  failed: false,
  showProgress: false,
  inputRef: createRef<HTMLInputElement | null>(),
  onInputChange: () => {},
  onDrop: () => {},
  setDragging: () => {},
});

describe("MusicSettingsView", () => {
  afterEach(cleanup);

  it("renders the sources intro", () => {
    const store = new ResourceStore({ retries: false });
    render(
      <ResourceProvider store={store}>
        <MusicSettingsView
          {...(baseProps() as unknown as Record<string, unknown>)}
        />
      </ResourceProvider>,
    );
    expect(screen.getByText(/Connect one scrobbler/)).toBeInTheDocument();
    expect(screen.getByText("History upload")).toBeInTheDocument();
  });

  it.each([
    [{ ok: true, text: "Libre.fm connected." }, null],
    [{ ok: false, text: "Could not connect Libre.fm." }, "alert"],
  ])("shows the scrobbler flash %j", (flash, role) => {
    const store = new ResourceStore({ retries: false });
    render(
      <ResourceProvider store={store}>
        <MusicSettingsView
          {...({ ...baseProps(), scrobblerFlash: flash } as unknown as Record<string, unknown>)}
        />
      </ResourceProvider>,
    );
    const node = screen.getByText(flash.text);
    expect(node.getAttribute("role")).toBe(role);
  });
});
