import { afterEach, describe, expect, it, vi } from "vitest";
import { EnrichmentService } from "../../src/music/enrichment/enrichment.service";
import type { CatalogService } from "../../src/music/catalog/catalog.service";
import type { FeatureFlagsService } from "../../src/features/feature-flags.service";
import type { PrismaService } from "../../src/prisma/prisma.service";

describe("music EnrichmentService drain", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("resumes queued tracks after Music is re-enabled", async () => {
    const state = { music: false, musicbrainz: true };
    const listeners = new Set<() => void>();
    const flags = {
      isDomainEnabled: vi.fn(async () => state.music),
      isSourceEnabled: vi.fn(async () => state.musicbrainz),
      onChange: (fn: () => void) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
    const prisma = {
      enrichmentJob: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "job-1" }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      track: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };
    const service = new EnrichmentService(
      prisma as unknown as PrismaService,
      {} as CatalogService,
      flags as unknown as FeatureFlagsService,
    );

    await service.enqueueTrack("t1");
    await vi.waitFor(() => {
      expect(flags.isDomainEnabled).toHaveBeenCalled();
    });
    expect(prisma.track.findUnique).not.toHaveBeenCalled();

    state.music = true;
    for (const fn of listeners) fn();
    await vi.waitFor(() => {
      expect(prisma.track.findUnique).toHaveBeenCalled();
    });

    service.onModuleDestroy();
  });

  it("does not enqueue tracks cooling down after repeated failures unless bypassed", async () => {
    const failedAt = new Date();
    const failed = { status: "failed", completedAt: null, updatedAt: failedAt };
    const prisma = {
      enrichmentJob: {
        findMany: vi.fn().mockResolvedValue([failed, failed, failed]),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "job-1" }),
      },
    };
    const flags = {
      isDomainEnabled: vi.fn(async () => false),
      isSourceEnabled: vi.fn(async () => true),
      onChange: () => () => {},
    };
    const service = new EnrichmentService(
      prisma as unknown as PrismaService,
      {} as CatalogService,
      flags as unknown as FeatureFlagsService,
    );

    await expect(service.enqueueTrack("t1")).resolves.toBe(false);
    expect(prisma.enrichmentJob.create).not.toHaveBeenCalled();

    await expect(service.enqueueTrack("t1", { bypassCooldown: true })).resolves.toBe(true);
    expect(prisma.enrichmentJob.create).toHaveBeenCalledTimes(1);
    expect(prisma.enrichmentJob.findMany).toHaveBeenCalledTimes(1);
    service.onModuleDestroy();
  });
});
