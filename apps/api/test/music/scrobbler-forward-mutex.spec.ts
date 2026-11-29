import { ForbiddenException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiKeysService } from "../../src/api-keys/api-keys.service";
import { ListenBrainzNativeMutexGuard } from "../../src/music/scrobbler/listenbrainz-native-mutex.guard";
import { ScrobblerConnections } from "../../src/music/scrobbler/scrobbler.connections";

function httpCtx(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as ExecutionContext;
}

describe("native scrobbling mutex with forward-only connections", () => {
  let mode = "forward";
  const count = vi.fn(
    async (args: { where: { mode: { in: string[] } } }) =>
      args.where.mode.in.includes(mode) ? 1 : 0,
  );
  const cache = {
    getJson: vi.fn(async () => null),
    setJson: vi.fn(async () => undefined),
    del: vi.fn(async () => undefined),
  };
  let connections: ScrobblerConnections;

  beforeEach(() => {
    vi.clearAllMocks();
    mode = "forward";
    connections = new ScrobblerConnections(
      { sourceConnection: { count } } as never,
      cache as never,
    );
  });

  describe("ListenBrainzNativeMutexGuard", () => {
    function guard() {
      return new ListenBrainzNativeMutexGuard(connections, {
        findByUsername: vi.fn().mockResolvedValue({ id: "u1" }),
        findByTokenHash: vi.fn(),
      } as never);
    }

    it("allows ListenBrainz ingest for a forward-only connection", async () => {
      await expect(
        guard().canActivate(httpCtx({ musicUser: { id: "u1", username: "s" } })),
      ).resolves.toBe(true);
      expect(count).toHaveBeenCalledWith({
        where: expect.objectContaining({ userId: "u1", mode: { in: ["import", "both"] } }),
      });
    });

    it.each(["import", "both"])("blocks ingest when mode is %s", async (m) => {
      mode = m;
      await expect(
        guard().canActivate(httpCtx({ params: { user: "s" } })),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe("ApiKeysService music_ingest", () => {
    const findUnique = vi.fn();

    function service() {
      findUnique.mockResolvedValue({ id: "u1", personaName: "Persona" });
      return new ApiKeysService(
        {
          $transaction: vi.fn((ops: unknown[]) => Promise.all(ops)),
          user: { findUnique },
          apiKey: {
            updateMany: vi.fn().mockResolvedValue({ count: 0 }),
            create: vi.fn().mockResolvedValue({
              id: "k1",
              type: "music_ingest",
              tokenPrefix: "abcd",
              label: null,
              createdAt: new Date(),
            }),
          },
        } as never,
        {
          ensureListenbrainzAccount: vi.fn(),
          getListenbrainzUsername: vi.fn().mockResolvedValue("persona"),
        } as never,
        connections,
      );
    }

    it("mints a music_ingest key for a forward-only connection", async () => {
      const created = await service().create("u1", { type: "music_ingest" });
      expect(created.token).toEqual(expect.any(String));
    });

    it("rejects minting when the connection also imports", async () => {
      mode = "both";
      await expect(service().create("u1", { type: "music_ingest" })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });
});
