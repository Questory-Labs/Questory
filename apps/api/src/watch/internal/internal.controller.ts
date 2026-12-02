import {
  Controller,
  Headers,
  Post,
  UnauthorizedException,
} from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import { LetterboxdScrapeSyncService } from "../letterboxd/letterboxd-scrape-sync.service";
import { WatchSyncQueue } from "../sync/watch-sync.queue";

function safeStringEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

@Controller("watch/internal/cron")
export class InternalController {
  constructor(
    private readonly queue: WatchSyncQueue,
    private readonly letterboxd: LetterboxdScrapeSyncService,
  ) {}

  private assertCron(auth?: string) {
    const secret = (process.env.CRON_SECRET || "").trim();
    if (!secret) throw new UnauthorizedException("CRON_SECRET unset");
    const token = auth?.replace(/^Bearer\s+/i, "").trim() || "";
    if (!token || !safeStringEqual(token, secret)) {
      throw new UnauthorizedException("Invalid cron secret");
    }
  }

  @Post("trakt-sync")
  async traktSync(@Headers("authorization") auth?: string) {
    this.assertCron(auth);
    return this.queue.enqueueConnected("trakt");
  }

  @Post("anilist-sync")
  async anilistSync(@Headers("authorization") auth?: string) {
    this.assertCron(auth);
    return this.queue.enqueueConnected("anilist");
  }

  @Post("mal-sync")
  async malSync(@Headers("authorization") auth?: string) {
    this.assertCron(auth);
    return this.queue.enqueueConnected("mal");
  }

  @Post("kitsu-sync")
  async kitsuSync(@Headers("authorization") auth?: string) {
    this.assertCron(auth);
    return this.queue.enqueueConnected("kitsu");
  }

  @Post("bangumi-sync")
  async bangumiSync(@Headers("authorization") auth?: string) {
    this.assertCron(auth);
    return this.queue.enqueueConnected("bangumi");
  }

  @Post("shikimori-sync")
  async shikimoriSync(@Headers("authorization") auth?: string) {
    this.assertCron(auth);
    return this.queue.enqueueConnected("shikimori");
  }

  @Post("letterboxd-scrape")
  async letterboxdScrape(@Headers("authorization") auth?: string) {
    this.assertCron(auth);
    return this.letterboxd.syncAll();
  }
}
