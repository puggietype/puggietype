// Daily challenge: pure, deterministic quote pick per UTC day. No app imports
// besides the lyric filter so it stays unit-testable against english.json.
import { filterLyricQuotes } from "../constants/lyric-quotes";

export const DAILY_SEED_PREFIX = "puggietype-daily-v1:";
export const DAILY_MIN_CHARS = 120;
export const DAILY_MAX_CHARS = 320;
const DAY_MS = 86_400_000;

export type DailyQuoteLike = {
  id: number;
  text?: string;
  source?: string;
  length?: number;
};

/** whole words only; any hit drops the quote from the daily pool */
const BLOCKED_WORDS = [
  // profanity
  "fuck\\w*",
  "shit\\w*",
  "bitch\\w*",
  "bastards?",
  "cunts?",
  "dicks?",
  "cocks?",
  "pussy",
  "piss\\w*",
  "ass",
  "asses",
  "asshole\\w*",
  "arse\\w*",
  "damn\\w*",
  "goddamn\\w*",
  "crap\\w*",
  "bollocks",
  "wank\\w*",
  "twat\\w*",
  "hell",
  // slurs and hate
  "nigg\\w*",
  "negro\\w*",
  "fag\\w*",
  "dykes?",
  "retard\\w*",
  "spic",
  "chink\\w*",
  "kikes?",
  "tranny",
  "whores?",
  "sluts?",
  "nazi\\w*",
  "hitler",
  "genocide",
  "lynch\\w*",
  "racis\\w*",
  // nsfw
  "sex\\w*",
  "porn\\w*",
  "naked",
  "nude\\w*",
  "orgasm\\w*",
  "penis\\w*",
  "vagina\\w*",
  "breasts?",
  "erotic\\w*",
  "rape\\w*",
  "raping",
  "rapist\\w*",
  "virgin\\w*",
  "masturbat\\w*",
  "horny",
  // self-harm
  "suicid\\w*",
  "self-harm",
  "kill (?:my|your|him|her|them)sel(?:f|ves)",
  "hang (?:my|your|him|her|them)sel(?:f|ves)",
  "cutting",
  "overdose\\w*",
];
const BLOCKED_RE = new RegExp(`\\b(?:${BLOCKED_WORDS.join("|")})\\b`, "i");
// any C0/C1 control char, incl. newlines and tabs
// oxlint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/;

export function isDailyEligible(quote: DailyQuoteLike): boolean {
  const text = quote.text;
  const source = quote.source;
  if (typeof text !== "string" || text.trim() === "") return false;
  if (typeof source !== "string" || source.trim() === "") return false;
  if (!Number.isInteger(quote.id)) return false;
  // the JSON length (the text is normalized in place once played)
  const length = quote.length ?? text.length;
  if (length < DAILY_MIN_CHARS || length > DAILY_MAX_CHARS) return false;
  if (CONTROL_RE.test(text) || CONTROL_RE.test(source)) return false;
  if (BLOCKED_RE.test(text) || BLOCKED_RE.test(source)) return false;
  return true;
}

/** the eligible English pool, sorted by id so the order never depends on the file */
export function dailyPool<T extends DailyQuoteLike>(quotes: readonly T[]): T[] {
  return filterLyricQuotes([...quotes], "english")
    .filter(isDailyEligible)
    .sort((a, b) => a.id - b.id);
}

/** UTC calendar day as YYYY-MM-DD */
export function utcDay(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function dayStartMs(day: string): number {
  return Date.parse(`${day}T00:00:00.000Z`);
}

export function previousUtcDay(day: string): string {
  return utcDay(dayStartMs(day) - DAY_MS);
}

/** 32-bit FNV-1a */
export function hashString(value: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function baseIndex(day: string, size: number): number {
  return hashString(DAILY_SEED_PREFIX + day) % size;
}

/**
 * index into `dailyPool` for `day`. Never yesterday's quote: yesterday's pick
 * was its base index or the one after it, so both are skipped.
 */
export function dailyIndex(day: string, size: number): number {
  if (size <= 0) return -1;
  let index = baseIndex(day, size);
  if (size < 3) return index;
  const y = baseIndex(previousUtcDay(day), size);
  const avoid = new Set([y, (y + 1) % size]);
  while (avoid.has(index)) index = (index + 1) % size;
  return index;
}

export function pickDailyQuote<T extends DailyQuoteLike>(
  pool: readonly T[],
  day: string,
): T | undefined {
  return pool[dailyIndex(day, pool.length)];
}

export function msUntilNextUtcDay(nowMs: number): number {
  return dayStartMs(utcDay(nowMs)) + DAY_MS - nowMs;
}

/** "5h 12m" (whole minutes, at least "1m") */
export function formatCountdown(ms: number): string {
  const totalMinutes = Math.max(1, Math.floor(ms / 60_000));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** "Dec 29, 2026" for a YYYY-MM-DD day */
export function formatUtcDayLabel(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${d}, ${y}`;
}
