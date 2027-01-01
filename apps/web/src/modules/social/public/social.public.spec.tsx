import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { FriendRelationship } from "@questorylabs/shared";

const session = vi.hoisted(() => ({ authReady: true, isAuthenticated: false }));
vi.mock("@/lib/api", () => ({ api: vi.fn() }));
vi.mock("@/hooks/useUser", () => ({ useUser: () => session }));

import { api } from "@/lib/api";
import { renderWithStore, routeApi, sentTo } from "@/test/mock-api";
import { friendProfile } from "@/test/social-fixtures";
import { loadSharedProfile } from "./social.public.api";
import { rememberRequest } from "./social.public.utils";
import { DeadLinkView, PublicProfileView } from "./social.public.view";

const apiMock = api as unknown as Mock;
const CODE = "7KM4XQ2WRT";
const none: FriendRelationship = {
  status: "none",
  requestId: null,
  friendId: null,
  allowsRequests: true,
};

const show = (relationship?: FriendRelationship, over: Record<string, unknown> = {}) => {
  routeApi(apiMock, {
    [`GET /social/relationship/${CODE}`]: relationship,
    "POST /social/requests": { status: "pending" },
    ...over,
  });
  return renderWithStore(<PublicProfileView code={CODE} profile={friendProfile} />);
};

describe("Friend link page", () => {
  beforeEach(() => {
    session.authReady = true;
    session.isAuthenticated = true;
    window.sessionStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("walks a signed-out visitor to an account and back", () => {
    session.isAuthenticated = false;
    show();
    fireEvent.click(screen.getByRole("button", { name: "Add Noor as a friend" }));
    expect(screen.getByText(/You need a Questory account/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute(
      "href",
      `/register?next=%2Fu%2F${CODE}`,
    );
    expect(apiMock).not.toHaveBeenCalled();
  });

  it("sends a request when asked", async () => {
    show(none);
    fireEvent.click(await screen.findByRole("button", { name: "Add Noor as a friend" }));
    await waitFor(() => expect(sentTo(apiMock, "POST /social/requests")).toEqual([{ code: CODE }]));
  });

  it("never sends one just because the page was opened", async () => {
    show(none);
    await screen.findByRole("button", { name: "Add Noor as a friend" });
    expect(sentTo(apiMock, "POST /social/requests")).toHaveLength(0);
  });

  it("finishes a request the visitor started before signing in, once", async () => {
    rememberRequest(CODE);
    show(none);
    await waitFor(() => expect(sentTo(apiMock, "POST /social/requests")).toHaveLength(1));
    cleanup();
    vi.clearAllMocks();
    show(none);
    await screen.findByRole("button", { name: "Add Noor as a friend" });
    expect(sentTo(apiMock, "POST /social/requests")).toHaveLength(0);
  });

  it("ignores a request started for someone else", async () => {
    rememberRequest("H9DPA3VNE6");
    show(none);
    await screen.findByRole("button", { name: "Add Noor as a friend" });
    expect(sentTo(apiMock, "POST /social/requests")).toHaveLength(0);
  });

  it.each([
    [{ ...none, status: "self" }, "link", "This is you. Edit privacy"],
    [{ ...none, status: "friends", friendId: "noor" }, "link", "You're friends. See profile"],
    [{ ...none, status: "incoming", requestId: "q1" }, "button", "Accept Noor's request"],
    [{ ...none, status: "outgoing", requestId: "q1" }, "button", "Cancel request"],
  ] as const)("offers the right next step for %o", async (relationship, role, name) => {
    show(relationship);
    expect(await screen.findByRole(role, { name })).toBeInTheDocument();
  });

  it("says when someone is not taking requests", async () => {
    show({ ...none, allowsRequests: false });
    expect(
      await screen.findByText("Noor isn't taking friend requests right now."),
    ).toBeInTheDocument();
  });

  it("explains a dead link", () => {
    session.isAuthenticated = false;
    renderWithStore(<DeadLinkView />);
    expect(
      screen.getByRole("heading", { name: "This link doesn't work anymore" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Enter a code" })).toHaveAttribute(
      "href",
      "/friends?add=1",
    );
  });
});

describe("loadSharedProfile", () => {
  const fetchMock = vi.fn();
  beforeEach(() => vi.stubGlobal("fetch", fetchMock));
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("does not ask the server about malformed codes", async () => {
    expect(await loadSharedProfile("../admin")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the profile, null for a dead link, and throws on other failures", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(friendProfile)));
    expect((await loadSharedProfile("7km4x-q2wrt"))?.name).toBe("Noor");
    expect(String(fetchMock.mock.calls[0]![0])).toMatch(/\/v1\/share\/profile\/7KM4XQ2WRT$/);
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 404 }));
    expect(await loadSharedProfile(CODE)).toBeNull();
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 503 }));
    await expect(loadSharedProfile(CODE)).rejects.toThrow("503");
  });
});
