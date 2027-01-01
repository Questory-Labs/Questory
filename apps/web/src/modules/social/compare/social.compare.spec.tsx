import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";

const enterprise = vi.hoisted(() => ({ enabled: false }));
vi.mock("@/lib/api", () => ({ api: vi.fn() }));
vi.mock("next/navigation", () => ({ useParams: () => ({ userId: "noor" }) }));
vi.mock("@/hooks/useUser", () => ({
  useUser: () => ({ user: { personaName: "Aria", avatarUrl: null } }),
}));
vi.mock("@/hooks/useEnterpriseEnabled", () => ({ useEnterpriseEnabled: () => enterprise }));

import { api } from "@/lib/api";
import { httpError, renderWithStore, routeApi, sentTo } from "@/test/mock-api";
import { profileCompare } from "@/test/social-fixtures";
import { CompareController } from "./social.compare.controller";
import { CompareView } from "./social.compare.view";

const apiMock = api as unknown as Mock;
const COMPARE = "GET /social/friends/noor/compare";

const renderPage = () =>
  renderWithStore(
    <CompareController>
      <CompareView />
    </CompareController>,
  );

describe("Compare page", () => {
  beforeEach(() => {
    enterprise.enabled = false;
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("compares the past year and switches to all time", async () => {
    routeApi(apiMock, { [COMPARE]: profileCompare });
    renderPage();
    expect(await screen.findByRole("heading", { name: "You and Noor" })).toBeInTheDocument();
    expect(screen.getByText("486")).toBeInTheDocument();
    expect(screen.getByText("612")).toBeInTheDocument();
    expect(screen.getByText("Hades II")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All time" }));
    expect(screen.getByText("2,140")).toBeInTheDocument();
    expect(screen.queryByText("Hades II")).not.toBeInTheDocument();
  });

  it("starts on all time when the past year is empty", async () => {
    const [games] = profileCompare.domains;
    routeApi(apiMock, {
      [COMPARE]: {
        ...profileCompare,
        domains: [{ ...games!, year: { total: { you: 0, friend: 0 }, items: [] } }],
      },
    });
    renderPage();
    expect(await screen.findByRole("button", { name: "All time" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("recommends from the list, and offers goals only where they exist", async () => {
    routeApi(apiMock, { [COMPARE]: profileCompare, "POST /social/recommendations": { ok: true } });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Recommend Outer Wilds" }));
    expect(await screen.findByRole("button", { name: "Sent Outer Wilds" })).toBeDisabled();
    expect(sentTo(apiMock, "POST /social/recommendations")).toEqual([
      { domain: "games", ref: "ow", friendId: "noor" },
    ]);
    expect(screen.queryByRole("button", { name: /a goal/ })).not.toBeInTheDocument();
    cleanup();
    enterprise.enabled = true;
    renderPage();
    expect(
      await screen.findByRole("button", { name: "Make Perfect Days a goal" }),
    ).toBeInTheDocument();
  });

  it("is closed to people who are not friends", async () => {
    routeApi(apiMock, { [COMPARE]: httpError(404, "Friend not found") });
    renderPage();
    expect(await screen.findByText("You're not friends with this person")).toBeInTheDocument();
  });
});
