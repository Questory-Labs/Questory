import { afterEach, describe, expect, it, vi } from "vitest";
import { EnrichmentService } from "../../src/watch/enrichment/enrichment.service";
import type { CatalogService } from "../../src/watch/catalog/catalog.service";
import type { FeatureFlagsService } from "../../src/features/feature-flags.service";
import type { PrismaService } from "../../src/prisma/prisma.service";
import type { TmdbService } from "../../src/watch/tmdb/tmdb.service";

describe("watch EnrichmentService drain", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("enriches each queued title once when several are enqueued together", async () => {
    vi.useFakeTimers();
    const flags = {
      isDomainEnabled: vi.fn(async () => true),
      isSourceEnabled: vi.fn(async () => true),
      onChange: () => () => {},
    };
    const findUnique = vi.fn().mockResolvedValue(null);
    const prisma = { title: { findUnique } };
    const service = new EnrichmentService(
      prisma as unknown as PrismaService,
      {} as CatalogService,
      {} as TmdbService,
      flags as unknown as FeatureFlagsService,
    );

    service.enqueueTitle("title-a");
    service.enqueueTitle("title-b");
    service.enqueueTitle("title-c");
    await vi.runAllTimersAsync();

    expect(findUnique.mock.calls.map((call) => call[0].where.id)).toEqual([
      "title-a",
      "title-b",
      "title-c",
    ]);
    service.onModuleDestroy();
  });

  it("skips TMDB for titles cooling down after repeated failures unless admin bypasses", async () => {
    vi.useFakeTimers();
    const flags = {
      isDomainEnabled: vi.fn(async () => true),
      isSourceEnabled: vi.fn(async () => true),
      onChange: () => () => {},
    };
    const failedAt = new Date();
    const failed = { status: "failed", completedAt: failedAt, updatedAt: failedAt };
    const prisma = {
      title: {
        findUnique: vi.fn().mockResolvedValue({ id: "t1", metadataSyncedAt: null }),
      },
      titleEnrichmentJob: {
        findMany: vi.fn().mockResolvedValue([failed, failed, failed]),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "job-1" }),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    const tmdb = { configured: vi.fn().mockReturnValue(false) };
    const service = new EnrichmentService(
      prisma as unknown as PrismaService,
      {} as CatalogService,
      tmdb as unknown as TmdbService,
      flags as unknown as FeatureFlagsService,
    );

    service.enqueueTitle("t1", { force: true });
    await vi.runAllTimersAsync();
    expect(prisma.titleEnrichmentJob.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.titleEnrichmentJob.create).not.toHaveBeenCalled();

    service.enqueueTitle("t1", { force: true, bypassCooldown: true });
    await vi.runAllTimersAsync();
    expect(prisma.titleEnrichmentJob.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.titleEnrichmentJob.create).toHaveBeenCalledTimes(1);
    service.onModuleDestroy();
  });
});
