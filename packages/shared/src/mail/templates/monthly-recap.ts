import type { Festival } from "../../festivals";
import { recapScene, sceneArt } from "../art";
import { big, button, paragraph, typeFooter } from "../components";
import { count } from "../format";
import { html } from "../html";
import { MAIL_THEME as t } from "../theme";
import type { MailBlock, MailTemplate, NotificationMailLinks } from "../types";
import { SAMPLE_SETTINGS, SAMPLE_SITE } from "./samples";

type RecapStat = {
  domain: "games" | "music" | "watch" | "read";
  value: number;
  unit: string;
  top: string | null;
};

export type MonthlyRecapMailData = {
  period: string;
  person: string;
  festivals: Festival[];
  country: string | null;
  days: number[];
  stats: RecapStat[];
};

const LABELS = { games: "Games", music: "Music", watch: "Watch", read: "Read" } as const;

const monthName = (period: string, style: "long" | "short"): string =>
  new Date(`${period}-01T00:00:00Z`).toLocaleString("en-US", { month: style, timeZone: "UTC" });

const weekday = (period: string, day: number): string =>
  new Date(`${period}-${String(day).padStart(2, "0")}T00:00:00Z`).toLocaleString("en-US", {
    weekday: "long",
    timeZone: "UTC",
  });

const summaryOf = (period: string, days: number[]): string => {
  const active = days.filter((level) => level > 0).length;
  if (active === 0) return "Here's how your month went.";
  const line = `You did something on ${active} of ${days.length} days.`;
  if (active === 1) return line;
  const busiest = days.indexOf(Math.max(...days)) + 1;
  return `${line} ${weekday(period, busiest)}, ${monthName(period, "long")} ${busiest} was your busiest.`;
};

const levelOf = (value: number, max: number): number =>
  value > 0 ? Math.max(1, Math.ceil((value / max) * (t.activity.length - 1))) : 0;

function dayStrip(period: string, days: number[]): MailBlock[] {
  const max = Math.max(...days);
  if (!(max > 0)) return [];
  const month = monthName(period, "short");
  const width = `${(100 / days.length).toFixed(3)}%`;
  return [
    {
      html: html`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="table-layout:fixed;"><tr>${days.map(
        (value) =>
          html`<td width="${width}" height="44" bgcolor="${t.activity[levelOf(value, max)]}" style="height:44px;font-size:0;line-height:0;border-right:2px solid ${t.background};">&nbsp;</td>`,
      )}</tr></table><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 28px;"><tr><td style="font-size:14px;color:${t.muted};">1 ${month}</td><td align="right" style="font-size:14px;color:${t.muted};text-align:right;">${days.length} ${month}</td></tr></table>`,
      text: "",
    },
  ];
}

const statCell = (stat: RecapStat | undefined, left: boolean) =>
  html`<td width="50%" valign="top" style="padding:${left ? "0 12px 0 0" : "0 0 0 12px"};">${
    stat &&
    html`<div style="padding:18px 0;border-top:1px solid ${t.line};"><div style="font-size:15px;line-height:1.4;font-weight:600;color:${t[stat.domain]};">${LABELS[stat.domain]}</div><div style="margin:4px 0;font-size:28px;line-height:1.15;font-weight:700;color:${t.ink};">${count(stat.value)} <span style="font-size:16px;font-weight:400;color:${t.muted};">${stat.unit}</span></div>${
      stat.top &&
      html`<div style="font-size:14px;line-height:1.45;color:${t.muted};overflow-wrap:anywhere;">Mostly ${stat.top}</div>`
    }</div>`
  }</td>`;

function statGrid(stats: RecapStat[]): MailBlock {
  const pairs = stats.flatMap((stat, i) => (i % 2 ? [] : [[stat, stats[i + 1]] as const]));
  return {
    html: html`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;table-layout:fixed;">${pairs.map(
      ([a, b]) => html`<tr>${statCell(a, true)}${statCell(b, false)}</tr>`,
    )}</table>`,
    text: stats
      .map(
        ({ domain, value, unit, top }) =>
          `${LABELS[domain]}: ${count(value)} ${unit}${top ? `, mostly ${top}` : ""}`,
      )
      .join("\n"),
  };
}

const sample = {
  url: `${SAMPLE_SITE}/library/rewind`,
  settingsUrl: SAMPLE_SETTINGS,
  person: "sample-person",
  stats: [
    { domain: "games", value: 42, unit: "hours", top: "Hades" },
    { domain: "music", value: 1284, unit: "plays", top: "Radiohead" },
    { domain: "watch", value: 19, unit: "episodes", top: "The Bear" },
    { domain: "read", value: 63, unit: "chapters", top: "Berserk" },
  ],
} satisfies Partial<MonthlyRecapMailData & NotificationMailLinks>;

const sampleDays = (length: number): number[] =>
  Array.from({ length }, (_, i) => Math.max(0, ((i * 7) % 11) - 3));

export const monthlyRecapMail: MailTemplate<MonthlyRecapMailData & NotificationMailLinks> = {
  name: "Monthly recap",
  samples: {
    "November, India": {
      ...sample,
      period: "2026-11",
      country: "IN",
      festivals: ["newyear", "kites", "valentine", "holi", "eid", "diwali", "christmas"],
      days: sampleDays(30),
    },
    "December, United States": {
      ...sample,
      period: "2026-12",
      country: "US",
      festivals: ["newyear", "valentine", "easter", "halloween", "christmas"],
      days: sampleDays(31),
    },
    "February, China": {
      ...sample,
      period: "2027-02",
      country: "CN",
      festivals: ["newyear", "lunarnewyear", "moonfest"],
      days: sampleDays(28),
    },
    "Quiet month": {
      ...sample,
      period: "2027-06",
      country: null,
      festivals: [],
      days: Array.from({ length: 30 }, (_, i) => (i === 8 ? 1 : 0)),
      stats: [{ domain: "music", value: 1, unit: "play", top: null }],
    },
  },
  render({ period, person, festivals, country, days, stats, url, settingsUrl }) {
    const month = monthName(period, "long");
    const summary = summaryOf(period, days);
    const totals = stats.slice(0, 2).map(({ value, unit }) => `${count(value)} ${unit}`);
    return {
      subject: `Your ${month}: ${totals.join(", ")}`,
      preheader: summary,
      art: {
        svg: sceneArt(recapScene(period, person, { festivals, country }), `${period}|${person}`),
        alt: "",
      },
      body: [
        big(month, t.ink, "h1"),
        paragraph(summary),
        ...dayStrip(period, days),
        statGrid(stats),
        ...button("See the full recap", url),
      ],
      footer: typeFooter("monthly-recap", settingsUrl),
    };
  },
};
