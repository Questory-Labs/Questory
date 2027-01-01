import { describe, expect, it } from "vitest";
import { FRIEND_CODE_ALPHABET, FRIEND_CODE_LENGTH } from "@questorylabs/shared";
import { CacheService } from "../../src/cache/cache.service";
import { FriendCodeService, generateFriendCode } from "../../src/social/friend-code.service";
import { FRIEND_CODE_REGENERATE_LIMIT } from "../../src/social/social.constants";
import { privacyFor } from "../support/privacy";

const setup = (collisions = 0) => {
  const codes = new Map<string, string>();
  let failures = collisions;
  const prisma = {
    friendCode: {
      findUnique: async ({ where }: any) => {
        if (where.userId) return codes.has(where.userId) ? { code: codes.get(where.userId) } : null;
        const owner = [...codes].find(([, code]) => code === where.code)?.[0];
        return owner ? { user: { id: owner, personaName: owner, avatarUrl: null } } : null;
      },
      upsert: async ({ where, create, update }: any) => {
        if (failures > 0) {
          failures -= 1;
          throw Object.assign(new Error("unique"), { code: "P2002" });
        }
        const code = codes.has(where.userId)
          ? (update.code ?? codes.get(where.userId))
          : create.code;
        codes.set(where.userId, code);
        return { code };
      },
    },
  } as any;
  return new FriendCodeService(
    prisma,
    privacyFor({ bea: { profileLinkEnabled: false } }),
    new CacheService(),
  );
};

describe("FriendCodeService", () => {
  it("generates codes from the unambiguous alphabet", () => {
    const code = generateFriendCode();
    expect(code).toHaveLength(FRIEND_CODE_LENGTH);
    expect([...code].every((char) => FRIEND_CODE_ALPHABET.includes(char))).toBe(true);
  });

  it("creates one code per person and keeps it", async () => {
    const service = setup();
    const first = await service.get("ada");
    expect(first.url.endsWith(`/u/${first.code}`)).toBe(true);
    expect((await service.get("ada")).code).toBe(first.code);
    expect((await service.get("bea")).linkEnabled).toBe(false);
  });

  it("stops the old code working as soon as it is replaced", async () => {
    const service = setup();
    const old = await service.get("ada");
    const fresh = await service.regenerate("ada");
    expect(fresh.code).not.toBe(old.code);
    await expect(service.findOwner(old.code)).resolves.toBeNull();
    await expect(service.findOwner(fresh.url)).resolves.toMatchObject({ id: "ada" });
  });

  it("retries when a code is already taken", async () => {
    await expect(setup(2).get("ada")).resolves.toMatchObject({ linkEnabled: true });
  });

  it("limits how often a code can be replaced", async () => {
    const service = setup();
    for (let i = 0; i < FRIEND_CODE_REGENERATE_LIMIT.max; i += 1) await service.regenerate("ada");
    await expect(service.regenerate("ada")).rejects.toThrow(/Too many/);
  });
});
