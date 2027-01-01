import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

const enterprise = vi.hoisted(() => ({ enabled: false }));
const session = vi.hoisted(() => ({ isDemo: false }));
vi.mock("@/lib/api", () => ({ api: vi.fn() }));
vi.mock("@/hooks/useUser", () => ({
  useUser: () => ({ user: { personaName: "Aria", avatarUrl: null, isDemo: session.isDemo } }),
}));
vi.mock("@/hooks/useEnterpriseEnabled", () => ({ useEnterpriseEnabled: () => enterprise }));

import { api } from "@/lib/api";
import { httpError, renderWithStore, routeApi, sentTo } from "@/test/mock-api";
import { catchUp } from "@/test/social-fixtures";
import { CatchUpController } from "./social.catch-up.controller";
import { CatchUpView } from "./social.catch-up.view";

const apiMock = api as unknown as Mock;
const code = { code: "7KM4XQ2WRT", url: "https://q.example/u/7KM4XQ2WRT", linkEnabled: true };

const routes = (over: Record<string, unknown> = {}) =>
  routeApi(apiMock, {
    "GET /social/catch-up": catchUp,
    "GET /social/code": code,
    "POST /social/catch-up/seen": { ok: true },
    ...over,
  });

const renderPage = () =>
  renderWithStore(
    <CatchUpController>
      <CatchUpView />
    </CatchUpController>,
  );

describe("Catch up page", () => {
  beforeEach(() => {
    enterprise.enabled = false;
    session.isDemo = false;
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("shows how far ahead friends are and what happened since last time", async () => {
    routes();
    renderPage();
    expect(await screen.findByText("3 episodes behind Saanvi")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "You 14, Saanvi 17, Noor 19 of 19 episodes" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Played 21 hours of Hades II and watched Perfect Days"),
    ).toBeInTheDocument();
    expect(screen.getByText("Start with the last album")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /goal/ })).not.toBeInTheDocument();
    await waitFor(() => expect(sentTo(apiMock, "POST /social/catch-up/seen")).toHaveLength(1));
  });

  it("still works when the visit cannot be saved", async () => {
    routes({ "POST /social/catch-up/seen": httpError(500, "boom") });
    renderPage();
    expect(await screen.findByText("3 episodes behind Saanvi")).toBeInTheDocument();
    await waitFor(() => expect(sentTo(apiMock, "POST /social/catch-up/seen")).toHaveLength(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does not write anything in the demo", async () => {
    session.isDemo = true;
    routes();
    renderPage();
    await screen.findByText("3 episodes behind Saanvi");
    expect(sentTo(apiMock, "POST /social/catch-up/seen")).toHaveLength(0);
  });

  it("hides a title and can undo it", async () => {
    routes({
      "POST /social/catch-up/hide": { ok: true },
      "POST /social/catch-up/unhide": { ok: true },
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Hide Severance" }));
    expect(await screen.findByText("Severance is hidden.")).toBeInTheDocument();
    expect(sentTo(apiMock, "POST /social/catch-up/hide")).toEqual([{ domain: "watch", ref: "sev" }]);
    fireEvent.click(screen.getByRole("button", { name: "Undo hiding Severance" }));
    expect(await screen.findByText("3 episodes behind Saanvi")).toBeInTheDocument();
  });

  it("dismisses a recommendation", async () => {
    routes({ "POST /social/recommendations/r1/dismiss": { ok: true } });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss Mitski" }));
    await waitFor(() =>
      expect(sentTo(apiMock, "POST /social/recommendations/r1/dismiss")).toHaveLength(1),
    );
  });

  it("sets and undoes a goal where goals exist", async () => {
    enterprise.enabled = true;
    routes({ "POST /goals": { id: "goal1" }, "DELETE /goals/goal1": { ok: true } });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Make Severance a goal" }));
    fireEvent.click(await screen.findByRole("button", { name: "Undo goal for Severance" }));
    expect(await screen.findByRole("button", { name: "Make Severance a goal" })).toBeInTheDocument();
    expect(sentTo(apiMock, "POST /goals")[0]).toMatchObject({
      kind: "show",
      targetRef: "show:sev",
      estimatedMinutes: 150,
    });
    expect(sentTo(apiMock, "DELETE /goals/goal1")).toHaveLength(1);
  });

  it("says so when there is nothing to catch up on", async () => {
    routes({ "GET /social/catch-up": { ...catchUp, behind: [], away: [], recommendations: [] } });
    renderPage();
    expect(await screen.findByText("You're level with everyone.")).toBeInTheDocument();
    expect(screen.getByText("Nothing new from your friends.")).toBeInTheDocument();
  });

  it("offers a retry on failure", async () => {
    routes({ "GET /social/catch-up": httpError(500, "boom") });
    renderPage();
    expect(
      await screen.findByText("Could not load what your friends are up to."),
    ).toBeInTheDocument();
  });
});
