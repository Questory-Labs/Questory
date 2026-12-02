import {
  ForbiddenException,
  Injectable,
  Logger,
  OnModuleInit,
} from "@nestjs/common";
import {
  FEATURE_DOMAINS,
  FEATURE_SOURCES,
  featureDisabledMessage,
  type AdminDomainFlags,
  type AdminSourceFlags,
  type AppStatus,
  type FeatureDomain,
  type FeatureFlagOrigin,
  type FeatureSource,
  type FlagWithOrigin,
  type SourceFlags,
} from "@questorylabs/shared";
import { PrismaService } from "../prisma/prisma.service";
import {
  DEMO_ENABLED_CONFIG_KEY,
  FEATURE_FLAGS_TTL_MS,
  featureConfigKey,
  sourceConfigKey,
} from "./features.constants";
import { missingSourceEnv } from "./source-env-requirements";

export type ResolvedFlags = {
  domains: AdminDomainFlags;
  sources: AdminSourceFlags;
  demo: { enabled: boolean };
};

function parseEnvBool(raw: string | undefined): boolean | undefined {
  if (raw == null) return undefined;
  const v = raw.trim().toLowerCase();
  if (!v) return undefined;
  if (v === "true" || v === "1" || v === "yes" || v === "on") return true;
  if (v === "false" || v === "0" || v === "no" || v === "off") return false;
  return undefined;
}

function domainEnvNames(domain: FeatureDomain): [string, string] {
  const upper = domain.toUpperCase();
  return [`FEATURE_${upper}`, `NEXT_PUBLIC_ENABLE_${upper}`];
}

@Injectable()
export class FeatureFlagsService implements OnModuleInit {
  private readonly logger = new Logger(FeatureFlagsService.name);
  private snapshot: ResolvedFlags | null = null;
  private loadedAt = 0;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    for (const source of FEATURE_SOURCES) {
      const missing = missingSourceEnv(source);
      if (missing.length > 0) {
        this.logger.warn(
          `Integration "${source}" disabled: missing env ${missing.join(", ")}`,
        );
      }
    }
  }

  invalidate() {
    this.snapshot = null;
    this.loadedAt = 0;
    this.emitChange();
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async isDomainEnabled(domain: FeatureDomain): Promise<boolean> {
    const snap = await this.getSnapshot();
    return snap.domains[domain].enabled;
  }

  async isSourceEnabled(source: FeatureSource): Promise<boolean> {
    const snap = await this.getSnapshot();
    return snap.sources[source].enabled;
  }

  async assertDomainEnabled(domain: FeatureDomain): Promise<void> {
    if (!(await this.isDomainEnabled(domain))) {
      throw new ForbiddenException(featureDisabledMessage(domain));
    }
  }

  async assertSourceEnabled(source: FeatureSource): Promise<void> {
    if (!(await this.isSourceEnabled(source))) {
      throw new ForbiddenException(featureDisabledMessage(source));
    }
  }

  async assertAnyDomainEnabled(
    domains: readonly FeatureDomain[],
  ): Promise<void> {
    for (const domain of domains) {
      if (await this.isDomainEnabled(domain)) return;
    }
    throw new ForbiddenException(
      featureDisabledMessage(domains[0] ?? "watch"),
    );
  }

  async getPublicStatus(): Promise<AppStatus> {
    const snap = await this.getSnapshot();
    const sources = {} as SourceFlags;
    for (const id of FEATURE_SOURCES) {
      sources[id] = snap.sources[id].enabled;
    }
    return {
      music: { enabled: snap.domains.music.enabled },
      watch: { enabled: snap.domains.watch.enabled },
      read: { enabled: snap.domains.read.enabled },
      sources,
      demo: { enabled: snap.demo.enabled },
    };
  }

  async isDemoEnabled(): Promise<boolean> {
    const snap = await this.getSnapshot();
    return snap.demo.enabled;
  }

  async setDemoEnabled(enabled: boolean): Promise<void> {
    await this.upsert(DEMO_ENABLED_CONFIG_KEY, enabled);
    if (!this.snapshot) {
      this.snapshot = this.resolve({});
    }
    this.snapshot.demo = { enabled };
    this.loadedAt = Date.now();
    this.emitChange();
  }

  async getAdminFlags(): Promise<ResolvedFlags> {
    return this.getSnapshot();
  }

  async setDomain(domain: FeatureDomain, enabled: boolean): Promise<void> {
    await this.upsert(featureConfigKey(domain), enabled);
    this.patchL1("domain", domain, enabled);
    this.emitChange();
  }

  async setSource(source: FeatureSource, enabled: boolean): Promise<void> {
    await this.upsert(sourceConfigKey(source), enabled);
    this.patchL1("source", source, enabled);
    this.emitChange();
  }

  async getSnapshot(force = false): Promise<ResolvedFlags> {
    const fresh =
      this.snapshot &&
      !force &&
      Date.now() - this.loadedAt < FEATURE_FLAGS_TTL_MS;
    if (fresh && this.snapshot) return this.snapshot;

    try {
      const rows = await this.prisma.appConfig.findMany({
        where: {
          OR: [
            { key: { startsWith: "feature." } },
            { key: { startsWith: "source." } },
            { key: DEMO_ENABLED_CONFIG_KEY },
          ],
        },
      });
      const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
      this.snapshot = this.resolve(map);
      this.loadedAt = Date.now();
      return this.snapshot;
    } catch (err) {
      this.logger.warn(
        `Feature flags DB read failed: ${err instanceof Error ? err.message : err}`,
      );
      if (this.snapshot) return this.snapshot;
      this.snapshot = this.resolve({});
      this.loadedAt = Date.now();
      return this.snapshot;
    }
  }

  private emitChange() {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        this.logger.warn(
          `Feature flag listener failed: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
  }

  private async upsert(key: string, enabled: boolean) {
    await this.prisma.appConfig.upsert({
      where: { key },
      create: { key, value: enabled ? "true" : "false" },
      update: { value: enabled ? "true" : "false" },
    });
  }

  private patchL1(
    kind: "domain" | "source",
    id: FeatureDomain | FeatureSource,
    enabled: boolean,
  ) {
    if (!this.snapshot) {
      this.snapshot = this.resolve({});
    }
    if (kind === "domain") {
      this.snapshot.domains[id as FeatureDomain] = { enabled, origin: "db" };
    } else {
      this.snapshot.sources[id as FeatureSource] = this.resolveSource(
        id as FeatureSource,
        enabled ? "true" : "false",
      );
    }
    this.loadedAt = Date.now();
  }

  private resolve(map: Record<string, string>): ResolvedFlags {
    const domains = {} as AdminDomainFlags;
    for (const domain of FEATURE_DOMAINS) {
      domains[domain] = this.resolveDomain(domain, map[featureConfigKey(domain)]);
    }
    const sources = {} as AdminSourceFlags;
    for (const source of FEATURE_SOURCES) {
      sources[source] = this.resolveSource(source, map[sourceConfigKey(source)]);
    }
    return {
      domains,
      sources,
      demo: { enabled: map[DEMO_ENABLED_CONFIG_KEY] === "true" },
    };
  }

  private resolveDomain(
    domain: FeatureDomain,
    stored: string | undefined,
  ): FlagWithOrigin {
    if (stored === "true" || stored === "false") {
      return { enabled: stored === "true", origin: "db" };
    }
    const [featureName, publicName] = domainEnvNames(domain);
    const fromFeature = parseEnvBool(process.env[featureName]);
    if (fromFeature !== undefined) {
      return { enabled: fromFeature, origin: "env" };
    }
    const fromPublic = parseEnvBool(process.env[publicName]);
    if (fromPublic !== undefined) {
      return { enabled: fromPublic, origin: "env" };
    }
    return { enabled: false, origin: "default" };
  }

  private resolveSource(
    source: FeatureSource,
    stored: string | undefined,
  ): FlagWithOrigin {
    if (missingSourceEnv(source).length > 0) {
      return { enabled: false, origin: "env" };
    }
    if (stored === "true" || stored === "false") {
      return { enabled: stored === "true", origin: "db" };
    }
    return { enabled: true, origin: "default" };
  }
}

export type { FeatureFlagOrigin };
