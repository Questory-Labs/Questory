import { classifySyncFailure } from "../lib/connected-sync";

type Entry = { userId: string; attemptsMade: number; rateLimitHits: number };

export class InlineSyncQueue {
  private readonly pending: Entry[] = [];
  private readonly queued = new Set<string>();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly retrying = new Map<
    string,
    { entry: Entry; timer: ReturnType<typeof setTimeout> }
  >();
  private running = 0;
  private pausedUntil = 0;
  private closed = false;

  constructor(
    private readonly concurrency: number,
    private readonly run: (userId: string) => Promise<void>,
    private readonly onGiveUp: (userId: string, err: unknown) => void,
  ) {}

  add(userId: string, front = false): boolean {
    if (this.closed) return false;
    if (this.queued.has(userId)) {
      if (front) this.moveToFront(userId);
      return false;
    }
    this.queued.add(userId);
    const entry = { userId, attemptsMade: 0, rateLimitHits: 0 };
    if (front) this.pending.unshift(entry);
    else this.pending.push(entry);
    this.pump();
    return true;
  }

  private moveToFront(userId: string) {
    const retry = this.retrying.get(userId);
    if (retry) {
      clearTimeout(retry.timer);
      this.timers.delete(retry.timer);
      this.retrying.delete(userId);
      this.pending.unshift(retry.entry);
      this.pump();
      return;
    }
    const i = this.pending.findIndex((e) => e.userId === userId);
    if (i > 0) this.pending.unshift(...this.pending.splice(i, 1));
  }

  close() {
    this.closed = true;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.retrying.clear();
    this.pending.length = 0;
    this.queued.clear();
  }

  private later(ms: number, fn: () => void): ReturnType<typeof setTimeout> {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    t.unref?.();
    this.timers.add(t);
    return t;
  }

  private pump() {
    if (this.closed) return;
    const wait = this.pausedUntil - Date.now();
    if (wait > 0) {
      this.later(wait, () => this.pump());
      return;
    }
    while (this.running < this.concurrency && this.pending.length > 0) {
      const entry = this.pending.shift()!;
      this.running += 1;
      void this.execute(entry).finally(() => {
        this.running -= 1;
        this.pump();
      });
    }
  }

  private async execute(entry: Entry) {
    try {
      await this.run(entry.userId);
      this.queued.delete(entry.userId);
    } catch (err) {
      const action = classifySyncFailure(
        err,
        entry.attemptsMade + 1,
        entry.rateLimitHits,
      );
      if (action.kind === "rate-limit") {
        this.pausedUntil = Math.max(this.pausedUntil, Date.now() + action.delayMs);
        this.pending.unshift({ ...entry, rateLimitHits: entry.rateLimitHits + 1 });
        return;
      }
      if (action.kind === "retry") {
        const next = { ...entry, attemptsMade: entry.attemptsMade + 1 };
        const timer = this.later(action.delayMs, () => {
          this.retrying.delete(entry.userId);
          this.pending.push(next);
          this.pump();
        });
        this.retrying.set(entry.userId, { entry: next, timer });
        return;
      }
      this.queued.delete(entry.userId);
      this.onGiveUp(entry.userId, err);
    }
  }
}
