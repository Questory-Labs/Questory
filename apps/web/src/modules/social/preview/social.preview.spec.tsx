import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";

vi.mock("@/lib/api", () => ({ api: vi.fn() }));

import { api } from "@/lib/api";
import { renderWithStore, routeApi } from "@/test/mock-api";
import { friendProfile } from "@/test/social-fixtures";
import { ProfilePreviewController } from "./social.preview.controller";
import { ProfilePreviewView } from "./social.preview.view";

describe("Profile preview", () => {
  afterEach(cleanup);

  it("switches between what friends and link visitors see", async () => {
    routeApi(api as unknown as Mock, {
      "GET /social/preview/friend": friendProfile,
      "GET /social/preview/link": { ...friendProfile, sections: [], wishlist: null },
    });
    renderWithStore(
      <ProfilePreviewController>
        <ProfilePreviewView />
      </ProfilePreviewController>,
    );
    expect(await screen.findByRole("heading", { name: "Games" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Anyone with your link" }));
    expect(
      await screen.findByText("People with your link see only your name and picture."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Games" })).not.toBeInTheDocument();
  });
});
