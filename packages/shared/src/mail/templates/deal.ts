import { friendGiftArt } from "../art";
import { big, button, gameArt, rows, title, typeFooter } from "../components";
import { money } from "../format";
import { MAIL_THEME as t } from "../theme";
import type { MailTemplate, NotificationMailLinks } from "../types";
import { SAMPLE_SETTINGS, SAMPLE_SITE, sampleSteamArt } from "./samples";

export type DealMailData = {
  reason: "target" | "historical_low" | "strong_score";
  game: string;
  imageUrl: string | null;
  currency: string;
  price: number;
  targetPrice: number | null;
  lowestPrice: number | null;
};

const HEADLINES: Record<DealMailData["reason"], (game: string) => string> = {
  target: (game) => `${game} hit your target price`,
  historical_low: (game) => `${game} is near its lowest price`,
  strong_score: (game) => `${game} looks like a good buy`,
};

const links = { url: `${SAMPLE_SITE}/wishlist`, settingsUrl: SAMPLE_SETTINGS };

export const dealMail: MailTemplate<DealMailData & NotificationMailLinks> = {
  name: "Price drop",
  samples: {
    "Target hit": {
      ...links,
      reason: "target",
      game: "Hades",
      imageUrl: sampleSteamArt(1145360),
      currency: "USD",
      price: 9.99,
      targetPrice: 10,
      lowestPrice: 8.74,
    },
    "Near its lowest, rupees": {
      ...links,
      reason: "historical_low",
      game: "Hollow Knight",
      imageUrl: sampleSteamArt(367520),
      currency: "INR",
      price: 1240,
      targetPrice: null,
      lowestPrice: 1199,
    },
    "No picture": {
      ...links,
      reason: "strong_score",
      game: "A Game Whose Publisher Never Heard of Short Titles",
      imageUrl: null,
      currency: "JPY",
      price: 980,
      targetPrice: null,
      lowestPrice: null,
    },
  },
  render({ reason, game, imageUrl, currency, price, targetPrice, lowestPrice, url, settingsUrl }) {
    const now = money(price, currency);
    const target = targetPrice === null ? null : money(targetPrice, currency);
    const lowest = lowestPrice === null ? null : money(lowestPrice, currency);
    const facts: [string, string][] = [
      ...(target ? [["Your target", target] as [string, string]] : []),
      ...(lowest ? [["Lowest we've seen", lowest] as [string, string]] : []),
    ];
    const standing = {
      target: target === now ? ", your target price" : ", under your target",
      historical_low: ", near its lowest price",
      strong_score: " right now",
    }[reason];
    return {
      subject: `${game} is ${now}${standing}`,
      preheader: facts.length
        ? facts.map(([label, value]) => `${label}: ${value}.`).join(" ")
        : "It's on your wishlist.",
      art: gameArt(imageUrl, game, () => friendGiftArt(game, game, "controller")),
      body: [
        title(HEADLINES[reason](game)),
        big(now, t.accent),
        ...(facts.length ? [rows(facts)] : []),
        ...button("Open wishlist", url),
      ],
      footer: typeFooter("deal", settingsUrl),
    };
  },
};
