import type { TypingSpeedUnit } from "@monkeytype/schemas/configs";

import { format } from "date-fns/format";

import { formatUtcDayLabel } from "../../../../../daily/picker";

import type { Character } from "../../../../../multiplayer/protocol";
import type { CompletedResult } from "../../../../../states/test";
import type { Formatting } from "../../../../../utils/format";

import { getLanguageDisplayString } from "../../../../../utils/strings";

export const CARD_SITE = "puggietype.com";

/** the fields a result card may show, and nothing else */
export type ResultCardPayload = {
  character: Character;
  /** e.g. "72", already in the player's unit */
  speed: string;
  unit: TypingSpeedUnit;
  /** e.g. "97%" */
  accuracy: string;
  raw: string;
  /** e.g. "time 30", "words 25 punctuation numbers", "time 15 spanish" */
  testType: string;
  /** local calendar date, e.g. "28 Nov 2026" */
  date: string;
  site: typeof CARD_SITE;
  /** the accounts API displayName, only after opt-in */
  handle?: string;
  /** a daily challenge run: "daily challenge · Dec 29, 2026" (UTC day) */
  daily?: { label: string; bestToday: boolean };
};

export type ResultCardSource = Pick<
  CompletedResult,
  | "wpm"
  | "rawWpm"
  | "acc"
  | "mode"
  | "mode2"
  | "punctuation"
  | "numbers"
  | "language"
  | "timestamp"
>;

/** "daily challenge · Dec 29, 2026" */
export function dailyCardLabel(day: string): string {
  return `daily challenge · ${formatUtcDayLabel(day)}`;
}

const QUOTE_GROUPS = ["short", "medium", "long", "thicc"];

function testType(result: ResultCardSource, quoteGroup?: number): string {
  let first: string = result.mode;
  if (result.mode === "time" || result.mode === "words") {
    first += ` ${result.mode2}`;
  } else if (result.mode === "quote" && quoteGroup !== undefined) {
    const group = QUOTE_GROUPS[quoteGroup];
    if (group !== undefined) first += ` ${group}`;
  }
  const parts = [first];
  if (result.punctuation) parts.push("punctuation");
  if (result.numbers) parts.push("numbers");
  if (result.mode !== "custom" && result.language !== "english") {
    parts.push(getLanguageDisplayString(result.language));
  }
  return parts.join(" ");
}

/**
 * Letters, digits, spaces, hyphens and apostrophes only (generated names are
 * "Brave Puggle 4821"), so a handle can't carry a link, @mention or #tag.
 */
export function cleanHandle(name: string | undefined): string | undefined {
  if (name === undefined) return undefined;
  const cleaned = name
    .replace(/[^\p{L}\p{N} '-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 32)
    .trim();
  return cleaned === "" ? undefined : cleaned;
}

export function buildResultCardPayload(
  result: ResultCardSource,
  options: {
    character: Character;
    formatting: Formatting;
    handle: string | undefined;
    quoteGroup?: number;
    /** the run's UTC challenge day and whether it is that day's best */
    daily?: { day: string; bestToday: boolean };
  },
): ResultCardPayload {
  const f = options.formatting;
  const speed = (wpm: number): string =>
    wpm >= 1000 ? "Infinite" : f.typingSpeed(wpm);
  const payload: ResultCardPayload = {
    character: options.character,
    speed: speed(result.wpm),
    unit: f.typingSpeedUnit,
    accuracy: result.acc === 100 ? "100%" : f.accuracy(result.acc),
    raw: speed(result.rawWpm),
    testType: testType(result, options.quoteGroup),
    date: format(new Date(result.timestamp), "d MMM yyyy"),
    site: CARD_SITE,
  };
  const handle = cleanHandle(options.handle);
  if (handle !== undefined) payload.handle = handle;
  if (options.daily !== undefined) {
    payload.daily = {
      label: dailyCardLabel(options.daily.day),
      bestToday: options.daily.bestToday,
    };
  }
  return payload;
}

/** native share text: stats and the plain host, no link, tags or mentions */
export function resultCardCaption(p: ResultCardPayload): string {
  if (p.daily !== undefined) {
    const best = p.daily.bestToday ? " • best today" : "";
    const by = p.handle !== undefined ? ` • ${p.handle}` : "";
    return `${p.daily.label} • ${p.speed} ${p.unit.toUpperCase()} • ${p.accuracy} acc${best}${by} on ${p.site}`;
  }
  const stats = `${p.speed} ${p.unit.toUpperCase()} • ${p.accuracy} acc • ${p.testType}`;
  const by = p.handle !== undefined ? ` • ${p.handle}` : "";
  return `${stats}${by} on ${p.site}`;
}

/** text alternative for the preview */
export function resultCardAlt(p: ResultCardPayload): string {
  const acc = p.accuracy.replace("%", " percent");
  const parts = [
    `${p.speed} ${p.unit.toUpperCase()}`,
    `${acc} accuracy`,
    `raw ${p.raw}`,
    p.testType,
    p.date,
  ];
  if (p.daily !== undefined) {
    parts.splice(0, 0, p.daily.label);
    parts.splice(parts.indexOf(p.date), 1);
    if (p.daily.bestToday) parts.push("best today");
  }
  if (p.handle !== undefined) parts.push(p.handle);
  return `PuggieType result: ${parts.join(", ")}.`;
}

export function resultCardFilename(now = new Date()): string {
  const timestamp = now.toISOString().replace(/[:.]/g, "-");
  return `puggietype-result-${timestamp}.png`;
}
