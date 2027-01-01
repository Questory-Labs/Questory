import { describe, expect, it, vi } from "vitest";
import { PrivacyService } from "../../src/privacy/privacy.service";
import { OPEN_AUDIENCES, privacyFor } from "../support/privacy";

const EMAIL = { address: null, unavailable: "no-smtp", confirmed: false, error: null, types: [] };

const setup = (row: unknown = null, domains = ["music", "watch", "read"]) => {
  const upsert = vi.fn().mockResolvedValue({});
  const email = { settings: vi.fn().mockResolvedValue(EMAIL), setTypes: vi.fn(), resend: vi.fn() };
  const service = new PrivacyService(
    { userPrivacy: { findUnique: async () => row, findMany: async () => [], upsert } } as any,
    { isDomainEnabled: async (domain: string) => domains.includes(domain) } as any,
    email as any,
  );
  return { service, upsert, email };
};

describe("PrivacyService", () => {
  it("defaults to friends only, findable, with a working link", async () => {
    await expect(setup().service.settings("ada")).resolves.toEqual({
      audiences: OPEN_AUDIENCES,
      steamDiscoverable: true,
      allowRequests: true,
      profileLinkEnabled: true,
      email: EMAIL,
    });
  });

  it.each([
    ["private", "friend", false],
    ["private", "link", false],
    ["friends", "friend", true],
    ["friends", "link", false],
    ["link", "friend", true],
    ["link", "link", true],
  ] as const)("%s section, %s viewer: %s", async (audience, viewer, expected) => {
    const privacy = privacyFor({ ada: { audiences: { music: audience } } });
    const visible = await privacy.visibleSections(await privacy.get("ada"), viewer);
    expect(visible.has("music")).toBe(expected);
  });

  it("treats an unknown stored audience as private", async () => {
    const privacy = privacyFor({ ada: { audiences: { games: "everyone" as never } } });
    expect((await privacy.get("ada")).audiences.games).toBe("private");
  });

  it("drops sections the server has turned off", async () => {
    const { service } = setup(null, ["watch"]);
    const visible = await service.visibleSections(await service.get("ada"), "friend");
    expect([...visible].sort()).toEqual(["activity", "games", "watch", "wishlist"]);
  });

  it("lists only people who can be found", async () => {
    const privacy = privacyFor({ bea: { steamDiscoverable: false } });
    await expect(privacy.discoverableUserIds(["ada", "bea", null])).resolves.toEqual(
      new Set(["ada"]),
    );
  });

  it("writes only what changed and passes email types on", async () => {
    const { service, upsert, email } = setup();
    await service.update("ada", { audiences: { read: "private" }, allowRequests: false });
    expect(upsert).toHaveBeenCalledWith({
      where: { userId: "ada" },
      create: { userId: "ada", read: "private", allowRequests: false },
      update: { read: "private", allowRequests: false },
    });
    expect(email.setTypes).not.toHaveBeenCalled();
    upsert.mockClear();
    await service.update("ada", { emailTypes: ["deal"] });
    expect(email.setTypes).toHaveBeenCalledWith("ada", ["deal"]);
    expect(upsert).not.toHaveBeenCalled();
  });
});
