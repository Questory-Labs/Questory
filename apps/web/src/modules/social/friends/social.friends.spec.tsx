import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { FriendRequestList, FriendSuggestionList, QuestoryFriendList } from "@questorylabs/shared";

vi.mock("@/lib/api", () => ({ api: vi.fn() }));
vi.mock("@/lib/clipboard", () => ({ copyText: vi.fn() }));

import { api } from "@/lib/api";
import { copyText } from "@/lib/clipboard";
import { httpError, renderWithStore, routeApi, sentTo } from "@/test/mock-api";
import { catchUp, noor, saanvi } from "@/test/social-fixtures";
import { FriendsPeopleController } from "./social.friends.controller";
import { FriendsPeopleView } from "./social.friends.view";

const apiMock = api as unknown as Mock;
const code = { code: "7KM4XQ2WRT", url: "https://q.example/u/7KM4XQ2WRT", linkEnabled: true };
const noFriends: QuestoryFriendList = { items: [], total: 0, page: 1, pageSize: 20 };
const noRequests: FriendRequestList = { incoming: [], outgoing: [] };
const noSuggestions: FriendSuggestionList = { items: [], steamLinked: false, otherSteamFriends: 0 };
const oneFriend: QuestoryFriendList = {
  ...noFriends,
  total: 1,
  items: [
    {
      user: noor,
      since: "2026-01-01T00:00:00.000Z",
      activity: { domain: "games", live: true, name: "Hades II", imageUrl: null, at: "2027-01-01T00:00:00.000Z" },
      common: { domain: "games", count: 64 },
    },
  ],
};

const routes = (over: Record<string, unknown> = {}) =>
  routeApi(apiMock, {
    "GET /social/friends": oneFriend,
    "GET /social/requests": noRequests,
    "GET /social/suggestions": noSuggestions,
    "GET /social/catch-up": catchUp,
    "GET /social/code": code,
    ...over,
  });

const renderPage = () =>
  renderWithStore(
    <FriendsPeopleController>
      <FriendsPeopleView />
    </FriendsPeopleController>,
  );

describe("Friends page", () => {
  beforeEach(() => window.history.replaceState(null, "", "/friends"));
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("lists friends with what they are doing and a link to their profile", async () => {
    routes();
    renderPage();
    expect(await screen.findByText("Playing Hades II")).toBeInTheDocument();
    expect(screen.getByText("64 games in common")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Noor's profile" })).toHaveAttribute(
      "href",
      "/friends/profile/noor",
    );
    expect(await screen.findByRole("link", { name: "Catch up 2" })).toHaveAttribute(
      "href",
      "/friends/catch-up",
    );
  });

  it("offers the code straight away when there is nobody yet, without needing Steam", async () => {
    routes({ "GET /social/friends": noFriends });
    renderPage();
    expect(await screen.findByText("Send someone your code")).toBeInTheDocument();
    expect(await screen.findByText("7KM4X-Q2WRT")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Connect it" })).toHaveAttribute(
      "href",
      "/settings/connections",
    );
    expect(screen.queryByRole("button", { name: "Add friend" })).not.toBeInTheDocument();
  });

  it("accepts and declines requests", async () => {
    routes({
      "GET /social/requests": {
        incoming: [{ id: "q1", user: saanvi, source: "code", createdAt: new Date().toISOString() }],
        outgoing: [],
      },
      "POST /social/requests/q1/accept": { ok: true },
      "POST /social/requests/q1/decline": { ok: true },
    });
    renderPage();
    expect(await screen.findByText("Used your friend code today")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept Saanvi" }));
    await waitFor(() => expect(sentTo(apiMock, "POST /social/requests/q1/accept")).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Decline Saanvi" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Decline Saanvi" }));
    await waitFor(() => expect(sentTo(apiMock, "POST /social/requests/q1/decline")).toHaveLength(1));
  });

  it("adds a detected Steam friend and links to the Steam comparison", async () => {
    routes({
      "GET /social/suggestions": {
        items: [{ steamId: "76561198000000001", name: "quietstorm", avatarUrl: null, commonGames: 21 }],
        steamLinked: true,
        otherSteamFriends: 48,
      },
      "POST /social/requests": { status: "pending" },
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Add quietstorm" }));
    await waitFor(() =>
      expect(sentTo(apiMock, "POST /social/requests")).toEqual([{ steamId: "76561198000000001" }]),
    );
    expect(screen.getByText(/48 other Steam friends aren't/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "compare Steam libraries" })).toHaveAttribute(
      "href",
      "/friends/steam",
    );
  });

  it("cancels a request that is still waiting", async () => {
    routes({
      "GET /social/requests": {
        incoming: [],
        outgoing: [{ id: "q2", user: saanvi, source: "code", createdAt: new Date().toISOString() }],
      },
      "DELETE /social/requests/q2": { ok: true },
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Cancel request to Saanvi" }));
    await waitFor(() => expect(sentTo(apiMock, "DELETE /social/requests/q2")).toHaveLength(1));
  });

  it("shows why an action failed", async () => {
    routes({
      "GET /social/requests": {
        incoming: [{ id: "q1", user: saanvi, source: "steam", createdAt: new Date().toISOString() }],
        outgoing: [],
      },
      "POST /social/requests/q1/accept": httpError(404, "Request not found"),
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Accept Saanvi" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Request not found");
  });

  it("lets people retry when friends cannot load", async () => {
    routes({ "GET /social/friends": httpError(500, "boom") });
    renderPage();
    expect(await screen.findByText("Could not load your friends.")).toBeInTheDocument();
    routes();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Playing Hades II")).toBeInTheDocument();
  });
});

describe("Add friend dialog", () => {
  beforeEach(() => window.history.replaceState(null, "", "/friends"));
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  const openDialog = async () => {
    renderPage();
    await screen.findByText("Playing Hades II");
    fireEvent.click(screen.getByRole("button", { name: "Add friend" }));
    await screen.findByText("7KM4X-Q2WRT");
  };

  it("copies the link and the code", async () => {
    vi.mocked(copyText).mockResolvedValue(true);
    routes();
    await openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    expect(await screen.findByRole("button", { name: "Link copied" })).toBeInTheDocument();
    expect(copyText).toHaveBeenLastCalledWith(code.url);
    fireEvent.click(screen.getByRole("button", { name: "Copy code" }));
    expect(await screen.findByRole("button", { name: "Code copied" })).toBeInTheDocument();
    expect(copyText).toHaveBeenLastCalledWith("7KM4X-Q2WRT");
  });

  it("checks a code before sending it", async () => {
    routes({ "POST /social/requests": { status: "pending" } });
    await openDialog();
    const input = screen.getByLabelText("Have a friend's code or link?");
    const send = screen.getByRole("button", { name: "Send request" });
    fireEvent.change(input, { target: { value: "abc" } });
    fireEvent.click(send);
    expect(screen.getByText("Codes have 10 letters and numbers.")).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "7km4x-q2wrt" } });
    fireEvent.click(send);
    expect(screen.getByText("That's your own code.")).toBeInTheDocument();
    expect(sentTo(apiMock, "POST /social/requests")).toHaveLength(0);
    fireEvent.change(input, { target: { value: "https://q.example/u/H9DPA3VNE6" } });
    fireEvent.click(send);
    expect(await screen.findByText("Request sent.")).toBeInTheDocument();
    expect(sentTo(apiMock, "POST /social/requests")).toEqual([{ code: "H9DPA3VNE6" }]);
  });

  it("replaces the code only after confirming", async () => {
    const next = { ...code, code: "H9DPA3VNE6", url: "https://q.example/u/H9DPA3VNE6" };
    routes({ "POST /social/code/regenerate": next });
    await openDialog();
    fireEvent.click(screen.getByRole("button", { name: "New code" }));
    expect(screen.getByRole("dialog", { name: "Replace your code?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Keep this code" }));
    expect(screen.getByText("7KM4X-Q2WRT")).toBeInTheDocument();
    expect(sentTo(apiMock, "POST /social/code/regenerate")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "New code" }));
    fireEvent.click(screen.getByRole("button", { name: "Replace code" }));
    expect(await screen.findByText("H9DPA-3VNE6")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Add a friend" })).toBeInTheDocument();
  });

  it("says when the link is switched off", async () => {
    routes({ "GET /social/code": { ...code, linkEnabled: false } });
    await openDialog();
    expect(screen.queryByRole("button", { name: "Copy link" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "privacy settings" })).toBeInTheDocument();
  });

  it("opens from a link that asks for it", async () => {
    window.history.replaceState(null, "", "/friends?add=1");
    routes();
    renderPage();
    expect(await screen.findByRole("dialog", { name: "Add a friend" })).toBeInTheDocument();
  });
});
