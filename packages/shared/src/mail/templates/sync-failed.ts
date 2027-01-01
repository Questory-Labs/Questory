import { syncStoppedArt } from "../art";
import { button, paragraph, rows, title, typeFooter } from "../components";
import { momentOf } from "../format";
import { MAIL_THEME as t } from "../theme";
import type { MailTemplate, NotificationMailLinks } from "../types";
import { SAMPLE_SETTINGS, SAMPLE_SITE } from "./samples";

export type SyncFailedMailData = {
  job: "library" | "wishlist" | "friends" | "metadata";
  reason: string;
  failedAt: string;
  lastSyncedAt: string | null;
};

const JOBS: Record<SyncFailedMailData["job"], { title: string; label: string; stale: string }> = {
  library: {
    title: "Your Steam library stopped syncing",
    label: "Library sync",
    stale: "new games and playtime",
  },
  wishlist: {
    title: "Your Steam wishlist stopped syncing",
    label: "Wishlist sync",
    stale: "wishlist changes and prices",
  },
  friends: {
    title: "Your Steam friends stopped syncing",
    label: "Friends sync",
    stale: "changes to your Steam friends",
  },
  metadata: {
    title: "Your game details stopped updating",
    label: "Game details",
    stale: "new prices and game details",
  },
};

const links = { url: `${SAMPLE_SITE}/settings/connections`, settingsUrl: SAMPLE_SETTINGS };

export const syncFailedMail: MailTemplate<SyncFailedMailData & NotificationMailLinks> = {
  name: "Sync stopped",
  samples: {
    Library: {
      ...links,
      job: "library",
      reason: "Lost connection to the database",
      failedAt: "2026-12-31T06:00:00Z",
      lastSyncedAt: "2026-12-30T18:12:00Z",
    },
    "Never synced": {
      ...links,
      job: "wishlist",
      reason: "Steam API returned 503 for IWishlistService/GetWishlist",
      failedAt: "2026-12-31T07:00:00Z",
      lastSyncedAt: null,
    },
  },
  render({ job, reason, failedAt, lastSyncedAt, url, settingsUrl }) {
    const { title: headline, label, stale } = JOBS[job];
    return {
      subject: headline,
      preheader: "Nothing was deleted. Check your connection to start it again.",
      art: { svg: syncStoppedArt(`${job}|${failedAt}`), alt: "" },
      body: [
        title(headline),
        paragraph(`Nothing was deleted, but ${stale} won't show up until it works again.`),
        rows([
          ["What failed", label],
          ["Reason", reason],
          ["Last good sync", lastSyncedAt ? momentOf(lastSyncedAt) : "None yet"],
        ]),
        ...button("Check connections", url, t.warm),
      ],
      footer: typeFooter("sync-failed", settingsUrl),
    };
  },
};
