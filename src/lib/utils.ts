import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Ensures a user-provided external URL is absolute, prepending https:// when
 * the value has no protocol (e.g. "aoe2companion.com/players/1"). Returns null
 * when the value cannot be turned into a valid URL.
 */
export function isHttpUrl(value: string | null | undefined): boolean {
  const trimmed = value?.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function toAbsoluteUrl(url: string | null | undefined): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    return isHttpUrl(parsed.toString()) ? parsed.toString() : null;
  } catch {
    try {
      const parsed = new URL("https://" + trimmed);
      return isHttpUrl(parsed.toString()) ? parsed.toString() : null;
    } catch {
      return null;
    }
  }
}

/**
 * Converts text into a URL friendly slug by lowercasing, removing accents, and replacing special characters with hyphens.
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const getIsProductionEnv = () => {
  return process.env.NODE_ENV === "production";
};

/**
 * Determines if a hex color is bright or dark.
 * @param hexColor Hex color string.
 * @returns True if the color is bright, false if dark.
 */
export function isBrightColor(hexColor: string): boolean {
  const hex = hexColor.replace("#", "");

  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);

  // Calculate perceived brightness (using formula for relative luminance)
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;

  return brightness > 120;
}

/**
 * Extracts the player profile ID from an AoE2Companion URL.
 *
 * Supports the canonical profile URL plus legacy formats that still exist on
 * stored user records, e.g.:
 * - https://www.aoe2companion.com/players/233750
 * - https://www.aoe2companion.com/profile/12191475
 * - https://app.aoe2companion.com/matches/users/9635844/main-profile
 *
 * @returns The player profile ID as a number, or null if the URL is invalid.
 */
export function getPlayerProfileIdFromCompanionUrl(url: string): number | null {
  if (!url) return null;

  const match =
    /\/players\/(\d+)(?:\/|\?|$)/.exec(url) ??
    /\/profile\/(\d+)(?:\/|\?|$)/.exec(url) ??
    /\/matches\/users\/(\d+)\/main-profile(?:\/|\?|$)/.exec(url);
  if (!match) return null;

  const profileId = Number(match[1]);
  return Number.isNaN(profileId) ? null : profileId;
}

const twitchHostname = "twitch.tv";
const twitchLoginPattern = /^[a-z0-9_]{1,25}$/i;

/** Twitch top-level paths that are not channel logins. */
const twitchReservedPaths = new Set([
  "activate",
  "directory",
  "downloads",
  "drops",
  "friends",
  "inventory",
  "jobs",
  "login",
  "logout",
  "messages",
  "p",
  "search",
  "settings",
  "signup",
  "store",
  "subscriptions",
  "turbo",
  "videos",
  "wallet",
]);

/**
 * Extracts the channel login from a Twitch channel URL.
 * @param url The stream URL (e.g., "https://www.twitch.tv/username").
 * @returns The lowercase Twitch login, or null when the URL is not a channel link.
 */
export function getTwitchLoginFromUrl(url: string): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    try {
      parsed = new URL(`https://${trimmed}`);
    } catch {
      return null;
    }
  }

  const host = parsed.hostname.toLowerCase().replace(/^(www|m)\./, "");
  if (host !== twitchHostname) return null;

  const [login] = parsed.pathname.split("/").filter(Boolean);
  if (!login) return null;

  const normalized = login.toLowerCase();
  if (twitchReservedPaths.has(normalized)) return null;
  if (!twitchLoginPattern.test(normalized)) return null;

  return normalized;
}

const aoe2CompanionHostname = "aoe2companion.com";
const aoe2CompanionProfilePath = /^\/players\/(\d{1,10})\/?$/;
const aoe2CompanionProfileMaxDigits = 10;

/**
 * Strictly parses an AoE2Companion profile URL.
 * @returns The numeric profile ID, or null when the URL is not a valid profile URL.
 */
export function parseCompanionProfileUrl(url: string): number | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    try {
      parsed = new URL(`https://${trimmed}`);
    } catch {
      return null;
    }
  }

  const host = parsed.hostname.replace(/^www\./, "");
  if (host !== aoe2CompanionHostname) return null;

  const match = aoe2CompanionProfilePath.exec(parsed.pathname);
  if (!match) return null;

  const id = match[1]!;
  if (id.length > aoe2CompanionProfileMaxDigits) return null;

  return Number(id);
}
