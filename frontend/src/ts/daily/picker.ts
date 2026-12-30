// Daily challenge: pure, deterministic quote pick per UTC day. No app imports
// besides the lyric filter and the allowlist so it stays unit-testable
// against english.json.
import { filterLyricQuotes } from "../constants/lyric-quotes";
import { DAILY_ALLOWLIST } from "./allowlist";

/** v2: shuffled cycles (v1 was a per-day hash that could repeat in weeks) */
export const DAILY_SEED_PREFIX = "puggietype-daily-v2:";
/** no quote comes back within this many days, also across cycle boundaries */
export const DAILY_REPEAT_WINDOW = 90;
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

const DEFAULT_ALLOW: ReadonlySet<number> = new Set(DAILY_ALLOWLIST);

/**
 * the eligible English pool, sorted by id so the order never depends on the
 * file. Only reviewed ids (allowlist.ts) qualify; the lyric filter and the
 * eligibility checks stay as extra layers.
 */
export function dailyPool<T extends DailyQuoteLike>(
  quotes: readonly T[],
  allow: ReadonlySet<number> = DEFAULT_ALLOW,
): T[] {
  return filterLyricQuotes([...quotes], "english")
    .filter((quote) => allow.has(quote.id))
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

/** whole UTC days since 1970-01-01 */
export function dayNumber(day: string): number {
  return Math.round(dayStartMs(day) / DAY_MS);
}

/** mulberry32: small seeded PRNG, floats in [0, 1) */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** seeded Fisher-Yates permutation of 0..size-1 for one cycle */
function rawCycle(cycle: number, size: number): number[] {
  const rand = seededRandom(hashString(`${DAILY_SEED_PREFIX}${size}:${cycle}`));
  const order = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  return order;
}

/** the repeat window that fits a pool of `size` (the full window needs 3x) */
export function repeatWindow(size: number): number {
  return Math.max(1, Math.min(DAILY_REPEAT_WINDOW, Math.floor(size / 3)));
}

const cycleCache = new Map<string, number[]>();

/**
 * the order of pool indexes for one cycle of `size` days. Every index once
 * per cycle. At the start of a cycle, any of the previous cycle's last
 * (window - 1) picks is swapped with one from the middle of the cycle, so no
 * quote repeats within `repeatWindow(size)` days across the boundary. The
 * tail is never touched, so each cycle depends only on its own raw shuffle
 * and the previous cycle's raw tail.
 */
export function dailyCycle(cycle: number, size: number): readonly number[] {
  const key = `${size}:${cycle}`;
  const cached = cycleCache.get(key);
  if (cached) return cached;
  const order = rawCycle(cycle, size);
  const w = repeatWindow(size);
  if (w > 1) {
    const recent = new Set(rawCycle(cycle - 1, size).slice(size - (w - 1)));
    let swap = w - 1;
    for (let i = 0; i < w - 1; i++) {
      if (!recent.has(order[i] as number)) continue;
      while (recent.has(order[swap] as number)) swap++;
      [order[i], order[swap]] = [order[swap] as number, order[i] as number];
      swap++;
    }
  }
  if (cycleCache.size > 8) cycleCache.clear();
  cycleCache.set(key, order);
  return order;
}

/**
 * index into `dailyPool` for `day`: days are split into cycles of pool size,
 * each a seeded shuffle, so a quote never repeats within a cycle nor within
 * `repeatWindow(size)` days across cycles.
 */
export function dailyIndex(day: string, size: number): number {
  if (size <= 0) return -1;
  const n = dayNumber(day);
  const cycle = Math.floor(n / size);
  return dailyCycle(cycle, size)[n - cycle * size] as number;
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
