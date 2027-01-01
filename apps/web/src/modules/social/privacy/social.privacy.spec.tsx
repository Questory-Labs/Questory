import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { PrivacySettings, PrivacyUpdate } from "@questorylabs/shared";

vi.mock("@/lib/api", () => ({ api: vi.fn() }));

import { api } from "@/lib/api";
import { httpError, renderWithStore, routeApi, sentTo } from "@/test/mock-api";
import { privacySettings } from "@/test/social-fixtures";
import { applyPrivacyUpdate, usePrivacySettings } from "./social.privacy.hooks";
import { PrivacySettingsSection } from "./social.privacy.view";

const apiMock = api as unknown as Mock;

const serve = (initial: PrivacySettings, over: Record<string, unknown> = {}) => {
  let current = initial;
  routeApi(apiMock, {
    "GET /privacy": () => current,
    "PATCH /privacy": (body: unknown) => {
      current = applyPrivacyUpdate(current, body as PrivacyUpdate);
      return current;
    },
    ...over,
  });
};

const Section = ({ showGoals = false }: { showGoals?: boolean }) => (
  <PrivacySettingsSection state={usePrivacySettings()} showGoals={showGoals} index={0} />
);

describe("Privacy settings", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("changes who sees one section and leaves the rest alone", async () => {
    serve(privacySettings);
    renderWithStore(<Section />);
    fireEvent.click(await screen.findByRole("radio", { name: "Games: Only me" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "Games: Only me" })).toBeChecked());
    expect(sentTo(apiMock, "PATCH /privacy")).toEqual([{ audiences: { games: "private" } }]);
    expect(screen.getByRole("radio", { name: "Music: Friends" })).toBeChecked();
  });

  it("turns discovery switches off", async () => {
    serve(privacySettings);
    renderWithStore(<Section />);
    const link = await screen.findByRole("switch", { name: "Profile link" });
    fireEvent.click(link);
    await waitFor(() => expect(link).not.toBeChecked());
    expect(sentTo(apiMock, "PATCH /privacy")).toEqual([{ profileLinkEnabled: false }]);
  });

  it("puts the old choice back when saving fails", async () => {
    serve(privacySettings, { "PATCH /privacy": httpError(500, "Could not save") });
    renderWithStore(<Section />);
    fireEvent.click(await screen.findByRole("radio", { name: "Games: Anyone with link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save");
    expect(screen.getByRole("radio", { name: "Games: Friends" })).toBeChecked();
  });

  it("asks for confirmation once an email is on, and can resend it", async () => {
    serve(privacySettings, { "POST /privacy/email/resend": () => ({
      ...privacySettings,
      email: { ...privacySettings.email, types: ["deal"] },
    }) });
    renderWithStore(<Section />);
    expect(await screen.findByText(/All off until you choose/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Wishlist deals" }));
    expect(await screen.findByText(/Nothing is sent until you open the link/)).toBeInTheDocument();
    expect(sentTo(apiMock, "PATCH /privacy")).toEqual([{ emailTypes: ["deal"] }]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Resend link" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Resend link" }));
    expect(await screen.findByRole("button", { name: "Sent again" })).toBeInTheDocument();
  });

  it("explains why emails are unavailable and locks the switches", async () => {
    serve({
      ...privacySettings,
      email: { ...privacySettings.email, unavailable: "no-smtp" },
    });
    renderWithStore(<Section />);
    expect(await screen.findByText(/This server can't send email yet/)).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Friend requests" })).toBeDisabled();
  });

  it("offers the goal email only where goals exist", async () => {
    serve(privacySettings);
    renderWithStore(<Section />);
    await screen.findByRole("switch", { name: "Friend requests" });
    expect(screen.queryByRole("switch", { name: "Goals" })).not.toBeInTheDocument();
    cleanup();
    renderWithStore(<Section showGoals />);
    expect(await screen.findByRole("switch", { name: "Goals" })).toBeInTheDocument();
  });
});
