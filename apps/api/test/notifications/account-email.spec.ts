import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CacheService } from "../../src/cache/cache.service";
import { encryptSecret } from "../../src/lib/secret-crypto";
import { AccountEmailService } from "../../src/notifications/account-email.service";
import {
  channelEmail,
  NotificationDeliveryService,
} from "../../src/notifications/delivery/notification-delivery.service";
import { NotificationChannelsService } from "../../src/notifications/notification-channels.service";

const ADDRESS = "ada@example.com";

const setup = (email: string | null = ADDRESS) => {
  const rows = new Map<string, any>();
  const user = { email };
  const prisma = {
    user: { findUnique: async () => user, findUniqueOrThrow: async () => user },
    appConfig: { findUnique: async () => null },
    notificationChannel: {
      findUnique: async ({ where }: any) => rows.get(where.id) ?? null,
      findFirst: async ({ where }: any) => {
        const row = rows.get(where.id);
        return row && (!where.source || row.source === where.source) ? row : null;
      },
      findMany: async () => [...rows.values()].filter((row) => row.enabled && row.verifiedAt),
      upsert: async ({ where, create, update }: any) => {
        const row = rows.has(where.id) ? { ...rows.get(where.id), ...update } : { ...create };
        rows.set(where.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = { ...rows.get(where.id), ...data };
        rows.set(where.id, row);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        if (!rows.has(where.id)) return { count: 0 };
        rows.set(where.id, { ...rows.get(where.id), ...data });
        return { count: 1 };
      },
      deleteMany: async ({ where }: any) => {
        const row = rows.get(where.id);
        if (!row || (where.source && row.source !== where.source)) return { count: 0 };
        rows.delete(where.id);
        return { count: 1 };
      },
    },
  } as any;
  const delivery = new NotificationDeliveryService(prisma);
  const verification = vi.spyOn(delivery, "sendVerificationEmail").mockResolvedValue();
  const channels = new NotificationChannelsService(prisma, new CacheService(), delivery);
  return {
    service: new AccountEmailService(prisma, delivery, channels),
    channels,
    delivery,
    rows,
    user,
    verification,
  };
};

describe("AccountEmailService", () => {
  beforeEach(() => {
    vi.stubEnv("SMTP_URL", "smtp://localhost");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends one confirmation and stays unconfirmed until it is opened", async () => {
    const { service, rows, verification } = setup();
    await service.setTypes("ada", ["friend-request"]);
    await service.setTypes("ada", ["friend-request", "deal"]);
    expect(verification).toHaveBeenCalledTimes(1);
    await expect(service.settings("ada")).resolves.toEqual({
      address: ADDRESS,
      unavailable: null,
      confirmed: false,
      error: null,
      types: ["friend-request", "deal"],
    });
    expect(rows.get("acct_ada").config).not.toContain(ADDRESS);
  });

  it("keeps the confirmation when everything is switched off and on again", async () => {
    const { service, rows, verification } = setup();
    await service.setTypes("ada", ["deal"]);
    rows.get("acct_ada").verifiedAt = new Date();
    await service.setTypes("ada", []);
    expect((await service.settings("ada")).types).toEqual([]);
    expect(rows.get("acct_ada").enabled).toBe(false);
    await service.setTypes("ada", ["deal"]);
    expect(verification).toHaveBeenCalledTimes(1);
    expect((await service.settings("ada")).confirmed).toBe(true);
  });

  it("asks again when the account address changes", async () => {
    const { service, rows, user, verification } = setup();
    await service.setTypes("ada", ["deal"]);
    rows.get("acct_ada").verifiedAt = new Date();
    user.email = "new@example.com";
    expect((await service.settings("ada")).confirmed).toBe(false);
    await service.setTypes("ada", ["deal"]);
    expect(verification).toHaveBeenCalledTimes(2);
    expect(rows.get("acct_ada").verifiedAt).toBeNull();
  });

  it("stops mailing the old address and confirms the new one on resend", async () => {
    const { service, delivery, rows, user, verification } = setup();
    const send = vi.spyOn(delivery, "sendToChannel").mockResolvedValue();
    const message = { type: "deal", title: "Deal", body: null, href: null };
    await service.setTypes("ada", ["deal"]);
    rows.get("acct_ada").verifiedAt = new Date();
    user.email = "new@example.com";
    await delivery.deliverNow({ userId: "ada", message });
    expect(send).not.toHaveBeenCalled();
    await service.resend("ada");
    expect(verification).toHaveBeenCalledTimes(2);
    expect(channelEmail(verification.mock.calls[1]![0])).toBe("new@example.com");
    expect(rows.get("acct_ada").verifiedAt).toBeNull();
    rows.get("acct_ada").verifiedAt = new Date();
    await delivery.deliverNow({ userId: "ada", message });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("explains why email is unavailable and refuses to switch it on", async () => {
    const noAddress = setup(null);
    expect((await noAddress.service.settings("ada")).unavailable).toBe("no-address");
    await expect(noAddress.service.setTypes("ada", ["deal"])).rejects.toThrow(/no email address/);
    vi.stubEnv("SMTP_URL", "");
    const noSmtp = setup();
    expect((await noSmtp.service.settings("ada")).unavailable).toBe("no-smtp");
    await expect(noSmtp.service.setTypes("ada", [])).resolves.toBeUndefined();
  });

  it("cannot be edited or deleted through the channel list", async () => {
    const { service, channels, rows } = setup();
    await service.setTypes("ada", ["deal"]);
    await expect(channels.remove("ada", "acct_ada")).rejects.toThrow("Channel not found");
    await expect(channels.update("ada", "acct_ada", { enabled: false })).rejects.toThrow(
      "Channel not found",
    );
    expect(rows.has("acct_ada")).toBe(true);
  });

  it("does not mail twice when a custom channel already covers the address", async () => {
    const { service, delivery, rows } = setup();
    await service.setTypes("ada", ["deal"]);
    rows.get("acct_ada").verifiedAt = new Date();
    const send = vi.spyOn(delivery, "sendToChannel").mockResolvedValue();
    const message = { type: "deal", title: "Deal", body: null, href: null };
    await delivery.deliverNow({ userId: "ada", message });
    expect(send.mock.calls.map(([row]) => row.id)).toEqual(["acct_ada"]);
    send.mockClear();
    rows.set("custom", {
      id: "custom",
      kind: "email",
      source: "custom",
      types: '["*"]',
      enabled: true,
      verifiedAt: new Date(),
      config: encryptSecret(JSON.stringify({ address: "ADA@example.com" })),
    });
    await delivery.deliverNow({ userId: "ada", message });
    expect(send.mock.calls.map(([row]) => row.id)).toEqual(["custom"]);
  });
});
