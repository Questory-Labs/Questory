import type { RecapSettings, RewindAllStats } from "@questorylabs/shared";
import type { MonthlyRecapMailData, NotificationMail } from "@questorylabs/shared/mail";

type Domains = RewindAllStats["domains"];
type RecapStat = MonthlyRecapMailData["stats"][number];

const unit = (value: number, name: string): string => (value === 1 ? name : `${name}s`);

const gamesStat = ({ totalMinutes, topGames }: NonNullable<Domains["games"]>): RecapStat => {
  const inHours = totalMinutes >= 60;
  const value = inHours ? Math.round(totalMinutes / 60) : Math.round(totalMinutes);
  return {
    domain: "games",
    value,
    unit: unit(value, inHours ? "hour" : "minute"),
    top: topGames?.[0]?.name ?? null,
  };
};

const musicStat = ({ totalPlays, topArtists }: NonNullable<Domains["music"]>): RecapStat => ({
  domain: "music",
  value: totalPlays,
  unit: unit(totalPlays, "play"),
  top: topArtists?.[0]?.name ?? null,
});

const watchStat = (stats: NonNullable<Domains["watch"]>): RecapStat => {
  const { totalWatches, movieWatches, showWatches, topTitles } = stats;
  const name = movieWatches === 0 ? "episode" : showWatches === 0 ? "film" : "watch";
  return {
    domain: "watch",
    value: totalWatches,
    unit: name === "watch" && totalWatches !== 1 ? "watches" : unit(totalWatches, name),
    top: topTitles?.[0]?.name ?? null,
  };
};

const readStat = (stats: NonNullable<Domains["read"]>): RecapStat => {
  const { chaptersLogged, uniqueTitles, topTitles } = stats;
  const value = chaptersLogged || uniqueTitles;
  return {
    domain: "read",
    value,
    unit: unit(value, chaptersLogged ? "chapter" : "title"),
    top: topTitles?.[0]?.name ?? null,
  };
};

export function dailyActivity(period: string, domains: Domains): number[] {
  const [year, month] = period.split("-").map(Number);
  const days = new Array<number>(new Date(Date.UTC(year, month, 0)).getUTCDate()).fill(0);
  for (const stats of Object.values(domains)) {
    const buckets = stats?.monthly ?? [];
    const max = Math.max(0, ...buckets.map((bucket) => bucket.count));
    if (max === 0) continue;
    for (const bucket of buckets) {
      const index = Number(bucket.month.slice(8, 10)) - 1;
      if (index in days) days[index] += bucket.count / max;
    }
  }
  return days.map((value) => Math.round(value * 1000) / 1000);
}

export const recapMail = (
  userId: string,
  period: string,
  domains: Domains,
  { festivals, country }: Pick<RecapSettings, "festivals" | "country">,
): NotificationMail => ({
  id: "monthly-recap",
  data: {
    period,
    person: userId,
    festivals,
    country,
    days: dailyActivity(period, domains),
    stats: [
      ...(domains.games ? [gamesStat(domains.games)] : []),
      ...(domains.music ? [musicStat(domains.music)] : []),
      ...(domains.watch ? [watchStat(domains.watch)] : []),
      ...(domains.read ? [readStat(domains.read)] : []),
    ],
  },
});
