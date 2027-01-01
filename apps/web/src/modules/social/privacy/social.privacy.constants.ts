import type {
  AccountEmailSettings,
  AccountEmailType,
  PrivacyAudience,
  PrivacySection,
  PrivacySettings,
} from "@questorylabs/shared";

export const AUDIENCE_LABEL: Record<PrivacyAudience, string> = {
  private: "Only me",
  friends: "Friends",
  link: "Anyone with link",
};

export const SECTION_LABEL: Record<PrivacySection, { name: string; color: string }> = {
  games: { name: "Games", color: "var(--games)" },
  music: { name: "Music", color: "var(--music)" },
  watch: { name: "Watch", color: "var(--watch)" },
  read: { name: "Read", color: "var(--read)" },
  wishlist: { name: "Wishlist", color: "#6d6d73" },
  activity: { name: "Recent activity", color: "#6d6d73" },
};

type DiscoveryKey = keyof Pick<
  PrivacySettings,
  "steamDiscoverable" | "allowRequests" | "profileLinkEnabled"
>;

export const DISCOVERY_SWITCHES: { key: DiscoveryKey; name: string; hint: string }[] = [
  {
    key: "steamDiscoverable",
    name: "Steam friends can find me",
    hint: "Shows them you're on Questory, with an Add button",
  },
  {
    key: "allowRequests",
    name: "Accept friend requests",
    hint: "Off stops all new requests, including by code",
  },
  {
    key: "profileLinkEnabled",
    name: "Profile link",
    hint: "Off makes your link show as not working. Your code still does",
  },
];

export const EMAIL_LABEL: Record<AccountEmailType, { name: string; hint: string }> = {
  "friend-request": { name: "Friend requests", hint: "Someone wants to add you" },
  "friend-accepted": { name: "Accepted requests", hint: "Someone said yes" },
  "friend-recommendation": {
    name: "Recommendations",
    hint: "A friend sends you something to try",
  },
  deal: { name: "Wishlist deals", hint: "A game hits your target price" },
  "monthly-recap": {
    name: "Monthly recap",
    hint: "Needs the monthly recap turned on in Notifications",
  },
  "goal-completed": { name: "Goals", hint: "You finish a goal" },
  "sync-failed": { name: "Sync problems", hint: "An account stops syncing" },
};

export const EMAIL_UNAVAILABLE: Record<
  NonNullable<AccountEmailSettings["unavailable"]>,
  string
> = {
  "no-smtp": "This server can't send email yet. Its admin has to set that up.",
  "no-address": "Your account has no email address to send to.",
  disabled: "Email notifications are turned off on this server.",
};
