import type { SocialDomain } from "../../social";
import { friendGiftArt, friendsArt, type Gift } from "../art";
import { button, gameArt, paragraph, quote, title, typeFooter } from "../components";
import type { MailTemplate, NotificationMailLinks } from "../types";
import { SAMPLE_SETTINGS, SAMPLE_SITE, sampleSteamArt } from "./samples";

type Friend = { friendId: string; friendName: string };

export type FriendRequestMailData = Friend;
export type FriendAcceptedMailData = Friend & { person: string };
export type FriendRecommendationMailData = Friend & {
  domain: SocialDomain;
  item: string;
  imageUrl: string | null;
  note: string | null;
};
export type FriendNewGameMailData = Friend & {
  game: string;
  imageUrl: string | null;
  onWishlist: boolean;
};

const DOMAIN_GIFT: Record<SocialDomain, Gift> = {
  games: "controller",
  music: "record",
  watch: "popcorn",
  read: "book",
};

const settingsUrl = SAMPLE_SETTINGS;

export const friendRequestMail: MailTemplate<FriendRequestMailData & NotificationMailLinks> = {
  name: "Friend request",
  samples: {
    Noor: { friendId: "noor", friendName: "Noor", url: `${SAMPLE_SITE}/friends`, settingsUrl },
    Benji: { friendId: "benji", friendName: "Benji", url: `${SAMPLE_SITE}/friends`, settingsUrl },
  },
  render({ friendId, friendName, url, settingsUrl: manageUrl }) {
    const headline = `${friendName} wants to be friends`;
    return {
      subject: headline,
      preheader: "Accept to see each other's profiles.",
      art: { svg: friendGiftArt(friendId, "request"), alt: "" },
      body: [
        title(headline),
        paragraph(
          "If you accept, you'll see each other's profiles. What you share is up to your privacy settings.",
        ),
        ...button("See the request", url),
      ],
      footer: typeFooter("friend-request", manageUrl),
    };
  },
};

export const friendAcceptedMail: MailTemplate<FriendAcceptedMailData & NotificationMailLinks> = {
  name: "Request accepted",
  samples: {
    Noor: {
      friendId: "noor",
      friendName: "Noor",
      person: "sample-person",
      url: `${SAMPLE_SITE}/friends/profile/noor`,
      settingsUrl,
    },
  },
  render({ friendId, friendName, person, url, settingsUrl: manageUrl }) {
    const headline = `You and ${friendName} are friends now`;
    return {
      subject: headline,
      preheader: "You can see each other's profiles.",
      art: { svg: friendsArt(person, friendId), alt: "" },
      body: [
        title(headline),
        paragraph("You can see each other's profiles."),
        ...button(`See ${friendName}'s profile`, url),
      ],
      footer: typeFooter("friend-accepted", manageUrl),
    };
  },
};

export const friendRecommendationMail: MailTemplate<
  FriendRecommendationMailData & NotificationMailLinks
> = {
  name: "Friend's pick",
  samples: {
    Game: {
      friendId: "saanvi",
      friendName: "Saanvi",
      domain: "games",
      item: "Hades",
      imageUrl: sampleSteamArt(1145360),
      note: "Short runs, great soundtrack, and it gets better after the first escape.",
      url: `${SAMPLE_SITE}/friends/catch-up`,
      settingsUrl,
    },
    "Show, no note": {
      friendId: "benji",
      friendName: "Benji",
      domain: "watch",
      item: "The Bear",
      imageUrl: null,
      note: null,
      url: `${SAMPLE_SITE}/friends/catch-up`,
      settingsUrl,
    },
  },
  render({ friendId, friendName, domain, item, imageUrl, note, url, settingsUrl: manageUrl }) {
    const headline = `${friendName} thinks you'd like ${item}`;
    return {
      subject: headline,
      preheader: note || "It's waiting in Catch up.",
      art: gameArt(domain === "games" ? imageUrl : null, item, () =>
        friendGiftArt(friendId, item, DOMAIN_GIFT[domain]),
      ),
      body: [
        title(headline),
        note ? quote(note) : paragraph("It's waiting in Catch up."),
        ...button("Open in Catch up", url),
      ],
      footer: typeFooter("friend-recommendation", manageUrl),
    };
  },
};

export const friendNewGameMail: MailTemplate<FriendNewGameMailData & NotificationMailLinks> = {
  name: "Friend got a game",
  samples: {
    "On your wishlist": {
      friendId: "benji",
      friendName: "Benji",
      game: "Hollow Knight",
      imageUrl: sampleSteamArt(367520),
      onWishlist: true,
      url: `${SAMPLE_SITE}/friends`,
      settingsUrl,
    },
  },
  render({ friendId, friendName, game, imageUrl, onWishlist, url, settingsUrl: manageUrl }) {
    const headline = `${friendName} just got ${game}`;
    const line = onWishlist ? "It's on your wishlist too." : "See what they're playing.";
    return {
      subject: headline,
      preheader: line,
      art: gameArt(imageUrl, game, () => friendGiftArt(friendId, game, "controller")),
      body: [title(headline), paragraph(line), ...button("See the game", url)],
      footer: typeFooter("friend-new-game", manageUrl),
    };
  },
};
