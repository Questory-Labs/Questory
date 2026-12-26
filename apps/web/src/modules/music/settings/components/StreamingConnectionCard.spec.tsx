import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ResourceProvider, ResourceStore } from "@questorylabs/qhttp/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StreamingConnectionCard } from "./StreamingConnectionCard";

vi.mock("@/lib/music", () => ({ musicFetch: vi.fn() }));
vi.mock("@/lib/demo-mode", () => ({
  isDemoModeActive: vi.fn(() => false),
  notifyDemoBlocked: vi.fn(),
}));

import { musicFetch } from "@/lib/music";
import { isDemoModeActive, notifyDemoBlocked } from "@/lib/demo-mode";

const REDIRECT = "http://127.0.0.1:4000/cb/spotify";
const AUTHORIZE = "/scrobbler/streaming/spotify/authorize";
const connected = {
  provider: "spotify",
  forward: false,
  username: "rj",
  lastSyncedAt: null,
  lastError: null,
};

function show(streaming: unknown, configured = true) {
  vi.mocked(musicFetch).mockImplementation(async (path: string) => {
    if (path === "/scrobbler/status") {
      return {
        streaming,
        streamingProviders: { spotify: { configured, enabled: true, redirectUri: REDIRECT } },
      };
    }
    if (path === AUTHORIZE) throw new Error("stop before navigation");
    return {};
  });
  const store = new ResourceStore({ retries: false });
  render(
    <ResourceProvider store={store}>
      <StreamingConnectionCard />
    </ResourceProvider>,
  );
}

describe("StreamingConnectionCard", () => {
  beforeEach(() => {
    vi.mocked(musicFetch).mockReset();
    vi.mocked(isDemoModeActive).mockReturnValue(false);
    vi.mocked(notifyDemoBlocked).mockReset();
  });
  afterEach(cleanup);

  it("hides when the server has no callback configured", async () => {
    show(null, false);
    await waitFor(() => expect(musicFetch).toHaveBeenCalled());
    expect(screen.queryByText("Spotify")).not.toBeInTheDocument();
  });

  it("shows the redirect URI and submits the Client ID", async () => {
    show(null);
    expect(await screen.findByText(REDIRECT)).toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "Connect Spotify" });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Spotify Client ID"), { target: { value: " abc " } });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(musicFetch).toHaveBeenCalledWith(AUTHORIZE, {
        method: "POST",
        body: JSON.stringify({ clientId: "abc" }),
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("stop before navigation");
  });

  it("toggles forwarding", async () => {
    show(connected);
    fireEvent.click(await screen.findByRole("checkbox"));
    await waitFor(() =>
      expect(musicFetch).toHaveBeenCalledWith("/scrobbler/streaming", {
        method: "PATCH",
        body: JSON.stringify({ forward: true }),
      }),
    );
  });

  it("reconnects an expired session without asking for the Client ID", async () => {
    show({ ...connected, lastError: "auth_failed" });
    fireEvent.click(await screen.findByRole("button", { name: "Reconnect" }));
    await waitFor(() =>
      expect(musicFetch).toHaveBeenCalledWith(AUTHORIZE, { method: "POST", body: "{}" }),
    );
  });

  it("disconnects after confirmation", async () => {
    show(connected);
    fireEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Disconnect" }).at(-1)!);
    await waitFor(() =>
      expect(musicFetch).toHaveBeenCalledWith("/scrobbler/streaming", { method: "DELETE" }),
    );
  });

  it("does not submit in demo mode", async () => {
    vi.mocked(isDemoModeActive).mockReturnValue(true);
    show(connected);
    fireEvent.click(await screen.findByRole("checkbox"));
    expect(notifyDemoBlocked).toHaveBeenCalled();
    expect(musicFetch).toHaveBeenCalledTimes(1);
  });
});
