import { randomInt } from "node:crypto";

const DEFAULT_NAME = /^Player \d{4}$/;
const STEAM_ID_NAME = /^(Steam )?\d{17}$/;
const EMAIL_NAME_MAX = 64;

export const defaultDisplayName = (): string => `Player ${randomInt(1000, 10_000)}`;

export const isEmailName = (name: string, email: string | null): boolean =>
  email != null && name === email.split("@")[0]!.slice(0, EMAIL_NAME_MAX);

export const isPlaceholderName = (user: { personaName: string; email: string | null }): boolean =>
  DEFAULT_NAME.test(user.personaName) ||
  STEAM_ID_NAME.test(user.personaName) ||
  isEmailName(user.personaName, user.email);
