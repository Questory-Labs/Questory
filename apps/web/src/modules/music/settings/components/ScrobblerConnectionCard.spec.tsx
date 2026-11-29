import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ResourceProvider, ResourceStore } from "@questorylabs/qhttp/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScrobblerConnectionCard, availableScrobblerProviders } from "./ScrobblerConnectionCard";

vi.mock("@/lib/music", () => ({
  musicFetch: vi.fn(),
  musicUrl: (path: string) => `http://api.test${path}`,
}));

vi.mock("@/lib/demo-mode", () => ({
  isDemoModeActive: vi.fn(() => false),
  notifyDemoBlocked: vi.fn(),
}));

import { musicFetch } from "@/lib/music";
import { isDemoModeActive, notifyDemoBlocked } from "@/lib/demo-mode";

const PROVIDERS = ["lastfm", "librefm", "lastfm_custom", "listenbrainz", "listenbrainz_custom"];

function wrap(ui: React.ReactNode) {
  const store = new ResourceStore({ retries: false });
  return render(<ResourceProvider store={store}>{ui}</ResourceProvider>);
}

function status(overrides: Record<string, unknown> = {}, enabled = PROVIDERS) {
  return {
    nativeScrobbling: false,
    lastfm: { configured: true, connected: false, username: null, lastSyncedAt: null, lastError: null },
    active: null,
    providers: Object.fromEntries(
      PROVIDERS.map((p) => [p, { configured: true, enabled: enabled.includes(p) }]),
    ),
    ...overrides,
  };
}

function active(overrides: Record<string, unknown> = {}) {
  return {
    provider: "listenbrainz",
    mode: "import",
    username: "rj",
    baseUrl: null,
    lastSyncedAt: null,
    lastError: null,
    forwardError: null,
    lastForwardedAt: null,
    pendingForwards: 0,
    ...overrides,
  };
}

function routeFetch(current: unknown, handlers: Record<string, unknown> = {}) {
  vi.mocked(musicFetch).mockImplementation(async (path: string) => {
    if (path === "/scrobbler/status") return current;
    if (path in handlers) {
      const value = handlers[path];
      if (value instanceof Error) throw value;
      return value;
    }
    return {};
  });
}

describe("availableScrobblerProviders", () => {
  it("keeps only configured and enabled providers", () => {
    expect(availableScrobblerProviders(status({}, ["librefm"]) as never)).toEqual(["librefm"]);
    expect(availableScrobblerProviders(undefined)).toEqual([]);
  });
});

describe("ScrobblerConnectionCard", () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.mocked(musicFetch).mockReset();
    vi.mocked(isDemoModeActive).mockReturnValue(false);
    vi.mocked(notifyDemoBlocked).mockReset();
  });

  it("hides when no provider is available and nothing is connected", async () => {
    routeFetch(status({}, []));
    wrap(<ScrobblerConnectionCard />);
    await waitFor(() => expect(musicFetch).toHaveBeenCalled());
    expect(screen.queryByText("Scrobbler")).not.toBeInTheDocument();
  });

  it("shows a status error instead of hiding when status fails", async () => {
    vi.mocked(musicFetch).mockRejectedValue(new Error("column mode does not exist"));
    wrap(<ScrobblerConnectionCard />);
    expect(await screen.findByText(/Could not load scrobbler status/)).toBeInTheDocument();
  });

  it("offers only enabled providers in the picker", async () => {
    routeFetch(status({}, ["librefm", "listenbrainz"]));
    wrap(<ScrobblerConnectionCard />);
    const group = await screen.findByRole("group", { name: "Scrobbler provider" });
    expect(group.querySelectorAll("button")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Last.fm" })).not.toBeInTheDocument();
  });

  it("connects ListenBrainz with a token and the chosen mode", async () => {
    routeFetch(status({}, ["listenbrainz"]), { "/scrobbler/listenbrainz/connect": { ok: true } });
    wrap(<ScrobblerConnectionCard />);
    const submit = await screen.findByRole("button", { name: "Connect ListenBrainz" });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText("User token"), { target: { value: " tok " } });
    fireEvent.click(screen.getByRole("button", { name: "Forward" }));
    fireEvent.click(submit);
    await waitFor(() =>
      expect(musicFetch).toHaveBeenCalledWith("/scrobbler/listenbrainz/connect", {
        method: "POST",
        body: JSON.stringify({ mode: "forward", token: "tok" }),
      }),
    );
  });

  it("starts web auth for Libre.fm and navigates to the returned URL", async () => {
    const original = window.location;
    const location = { ...original, href: "" };
    Object.defineProperty(window, "location", { configurable: true, value: location });
    routeFetch(status({}, ["librefm"]), {
      "/scrobbler/librefm/authorize": { url: "https://libre.fm/api/auth/?token=t" },
    });
    wrap(<ScrobblerConnectionCard />);
    fireEvent.click(await screen.findByRole("button", { name: "Connect Libre.fm" }));
    await waitFor(() => expect(location.href).toBe("https://libre.fm/api/auth/?token=t"));
    expect(musicFetch).toHaveBeenCalledWith("/scrobbler/librefm/authorize", {
      method: "POST",
      body: JSON.stringify({ mode: "import" }),
    });
    Object.defineProperty(window, "location", { configurable: true, value: original });
  });

  it("surfaces a connect error from the API", async () => {
    routeFetch(status({}, ["listenbrainz"]), {
      "/scrobbler/listenbrainz/connect": new Error("Invalid ListenBrainz token"),
    });
    wrap(<ScrobblerConnectionCard />);
    fireEvent.change(await screen.findByLabelText("User token"), { target: { value: "bad" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect ListenBrainz" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid ListenBrainz token");
  });

  it("clears a connect error when a field changes", async () => {
    routeFetch(status({}, ["listenbrainz"]), {
      "/scrobbler/listenbrainz/connect": new Error("Invalid ListenBrainz token"),
    });
    wrap(<ScrobblerConnectionCard />);
    fireEvent.change(await screen.findByLabelText("User token"), { target: { value: "bad" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect ListenBrainz" }));
    await screen.findByRole("alert");
    fireEvent.change(screen.getByLabelText("User token"), { target: { value: "bad2" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("offers a reconnect form with the current mode when the session expired", async () => {
    routeFetch(status({ active: active({ mode: "both", lastError: "auth_failed" }) }), {
      "/scrobbler/listenbrainz/connect": { ok: true },
    });
    wrap(<ScrobblerConnectionCard />);
    fireEvent.click(await screen.findByRole("button", { name: "Reconnect" }));
    fireEvent.change(screen.getByLabelText("User token"), { target: { value: "new" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect ListenBrainz" }));
    await waitFor(() =>
      expect(musicFetch).toHaveBeenCalledWith("/scrobbler/listenbrainz/connect", {
        method: "POST",
        body: JSON.stringify({ mode: "both", token: "new" }),
      }),
    );
    expect(screen.getByRole("button", { name: "Disconnect" })).toBeInTheDocument();
  });

  it("reconnects with the mode last saved from the card's picker", async () => {
    const handlers = {
      "/scrobbler/mode": { ok: true },
      "/scrobbler/listenbrainz/connect": { ok: true },
    };
    routeFetch(status({ active: active({ mode: "both", lastError: "auth_failed" }) }), handlers);
    wrap(<ScrobblerConnectionCard />);
    fireEvent.click(await screen.findByRole("button", { name: "Reconnect" }));
    expect(screen.getAllByRole("group", { name: "Scrobbler mode" })).toHaveLength(1);
    routeFetch(status({ active: active({ mode: "forward", lastError: "auth_failed" }) }), handlers);
    fireEvent.click(screen.getByRole("button", { name: /^Forward/ }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Forward/ })).toHaveAttribute("aria-pressed", "true"),
    );
    fireEvent.change(screen.getByLabelText("User token"), { target: { value: "new" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect ListenBrainz" }));
    await waitFor(() =>
      expect(musicFetch).toHaveBeenCalledWith("/scrobbler/listenbrainz/connect", {
        method: "POST",
        body: JSON.stringify({ mode: "forward", token: "new" }),
      }),
    );
  });

  it("hides reconnect for non-auth errors", async () => {
    routeFetch(status({ active: active({ lastError: "timeout" }) }));
    wrap(<ScrobblerConnectionCard />);
    await screen.findByRole("button", { name: "Disconnect" });
    expect(screen.queryByRole("button", { name: "Reconnect" })).not.toBeInTheDocument();
  });

  it("does not submit in demo mode", async () => {
    vi.mocked(isDemoModeActive).mockReturnValue(true);
    routeFetch(status({}, ["librefm"]));
    wrap(<ScrobblerConnectionCard />);
    fireEvent.click(await screen.findByRole("button", { name: "Connect Libre.fm" }));
    expect(notifyDemoBlocked).toHaveBeenCalled();
    expect(musicFetch).not.toHaveBeenCalledWith(
      "/scrobbler/librefm/authorize",
      expect.anything(),
    );
  });

  it("requires URL, key and secret for a custom Last.fm-compatible server", async () => {
    routeFetch(status({}, ["lastfm_custom"]));
    wrap(<ScrobblerConnectionCard />);
    const submit = await screen.findByRole("button", {
      name: "Connect Custom Last.fm-compatible",
    });
    fireEvent.change(screen.getByLabelText("API URL"), {
      target: { value: "https://scrobble.example/2.0/" },
    });
    fireEvent.change(screen.getByLabelText("API key"), { target: { value: "k" } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText("API secret"), { target: { value: "s" } });
    expect(submit).toBeEnabled();
  });

  it("shows the connected account, forward stats and errors", async () => {
    routeFetch(
      status({
        active: active({
          mode: "both",
          baseUrl: "https://lb.example",
          provider: "listenbrainz_custom",
          pendingForwards: 3,
          forwardError: "auth_failed",
        }),
      }),
    );
    wrap(<ScrobblerConnectionCard />);
    expect(await screen.findByText(/Connected as rj · https:\/\/lb.example/)).toBeInTheDocument();
    expect(screen.getByText(/3 queued/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/Forwarding paused: .*session expired/);
    expect(screen.getByText(/Disconnect Custom ListenBrainz-compatible first/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Both" })).toHaveAttribute("aria-pressed", "true");
  });

  it("notes that forward-only keeps ListenBrainz ingest available", async () => {
    routeFetch(status({ active: active({ mode: "forward" }) }));
    wrap(<ScrobblerConnectionCard />);
    expect(await screen.findByText(/ingest stays available in forward-only mode/)).toBeInTheDocument();
  });

  it("patches the mode when a different one is picked", async () => {
    routeFetch(status({ active: active() }));
    wrap(<ScrobblerConnectionCard />);
    fireEvent.click(await screen.findByRole("button", { name: "Import" }));
    fireEvent.click(screen.getByRole("button", { name: "Forward" }));
    await waitFor(() =>
      expect(musicFetch).toHaveBeenCalledWith("/scrobbler/mode", {
        method: "PATCH",
        body: JSON.stringify({ mode: "forward" }),
      }),
    );
    expect(vi.mocked(musicFetch).mock.calls.filter(([p]) => p === "/scrobbler/mode")).toHaveLength(1);
  });

  it("disconnects after confirmation", async () => {
    routeFetch(status({ active: active() }));
    wrap(<ScrobblerConnectionCard />);
    fireEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
    expect(screen.getByText("Disconnect ListenBrainz?")).toBeInTheDocument();
    const buttons = screen.getAllByRole("button", { name: "Disconnect" });
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() =>
      expect(musicFetch).toHaveBeenCalledWith("/scrobbler", { method: "DELETE" }),
    );
  });
});
