import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

const push = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ api: vi.fn() }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ userId: "noor" }),
  useRouter: () => ({ push }),
}));

import { api } from "@/lib/api";
import { httpError, renderWithStore, routeApi, sentTo } from "@/test/mock-api";
import { friendProfile, profileCompare } from "@/test/social-fixtures";
import { FriendProfileController } from "./social.profile.controller";
import { FriendProfileView } from "./social.profile.view";

const apiMock = api as unknown as Mock;
const PROFILE = "GET /social/friends/noor/profile";
const COMPARE = "GET /social/friends/noor/compare";

const renderPage = () =>
  renderWithStore(
    <FriendProfileController>
      <FriendProfileView />
    </FriendProfileController>,
  );

describe("Friend profile", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("shows what you have in common and loads the comparison only when needed", async () => {
    routeApi(apiMock, { [PROFILE]: friendProfile });
    renderPage();
    expect(await screen.findByRole("heading", { name: "Noor", level: 1 })).toBeInTheDocument();
    expect(screen.getByText("Deep Rock Galactic")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Compare everything" })).toHaveAttribute(
      "href",
      "/friends/profile/noor/compare",
    );
    expect(sentTo(apiMock, COMPARE)).toHaveLength(0);
  });

  it("sends a recommendation with a note", async () => {
    routeApi(apiMock, {
      [PROFILE]: friendProfile,
      [COMPARE]: profileCompare,
      "POST /social/recommendations": { ok: true },
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Recommend something" }));
    fireEvent.click(await screen.findByRole("button", { name: "Tunic" }));
    fireEvent.change(screen.getByLabelText("Add a note, if you like"), {
      target: { value: "  Go in blind " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Sent Tunic.")).toBeInTheDocument();
    expect(sentTo(apiMock, "POST /social/recommendations")).toEqual([
      { domain: "games", ref: "tunic", note: "Go in blind", friendId: "noor" },
    ]);
  });

  it("removes a friend only after confirming", async () => {
    routeApi(apiMock, { [PROFILE]: friendProfile, "DELETE /social/friends/noor": { ok: true } });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(screen.getByRole("dialog", { name: "Remove Noor?" })).toBeInTheDocument();
    expect(sentTo(apiMock, "DELETE /social/friends/noor")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Remove friend" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/friends"));
  });

  it("keeps strangers out, and tells a failure apart from that", async () => {
    routeApi(apiMock, { [PROFILE]: httpError(404, "Friend not found") });
    renderPage();
    expect(await screen.findByText("You're not friends with this person")).toBeInTheDocument();
    cleanup();
    routeApi(apiMock, { [PROFILE]: httpError(500, "boom") });
    renderPage();
    expect(await screen.findByText("Could not load this profile.")).toBeInTheDocument();
  });
});
