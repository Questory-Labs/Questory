import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthService } from "../../src/auth/auth.service";

describe("AuthService.register", () => {
  beforeEach(() => void vi.stubEnv("ADMIN_EMAILS", ""));
  afterEach(() => vi.unstubAllEnvs());

  it("does not put any of the email address in the public name", async () => {
    const create = vi.fn(async ({ data }: any) => ({ id: "u1", ...data }));
    const prisma = {
      user: { count: async () => 0, findUnique: async () => null, create },
      appConfig: { findUnique: async () => null },
    };
    const service = new AuthService(
      prisma as any,
      {} as any,
      { getSteamId: async () => null } as any,
      {} as any,
    );
    const user = await service.register("ada.lovelace@gmail.com", "long-password-1");
    expect(user.personaName).toMatch(/^Player \d{4}$/);
    expect(create).toHaveBeenCalledTimes(1);
  });
});
