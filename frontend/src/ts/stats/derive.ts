// Personal stats: pure read-side helpers (tiles, charts, streak, weak keys,
// bests). No app imports; StatsPage feeds these the stored data.
import {
  beatsPb,
  COUNTED_CHARS,
  KeyTotals,
  localDay,
  StatsMode,
  StatsPb,
  StatsResult,
  StatsStore,
} from "./store";

export const RECENT_COUNT = 10;
export const ROLLING_WINDOW = 10;
export const WEAK_KEY_LIMIT = 8;
export const WEAK_KEY_MIN_TYPED = 30;
export const STRIP_DAYS = 30;

/** the parts of an input event weak keys read (TestEventNoMs fits this) */
export type StatsInputEvent = {
  type: string;
  data: {
    inputType?: string;
    data?: string;
    correct?: boolean;
    wordIndex?: number;
    charIndex?: number;
    automatic?: true;
    isCompositionEnding?: true;
    commitsWord?: true;
  };
};

/**
 * typed/missed per target character from the event log. Only real key
 * presses count: no automatic edits, IME commits, spaces or extra letters
 * past the end of a word, and only a-z, 0-9 and common punctuation.
 * Letters are lower-cased; a retry after a mistake counts again.
 */
export function keyTotalsFromEvents(
  events: readonly StatsInputEvent[],
  targetWords: readonly string[],
): KeyTotals {
  const out: KeyTotals = {};
  for (const e of events) {
    if (e.type !== "input") continue;
    const d = e.data;
    if (d.inputType !== "insertText") continue;
    if (d.automatic || d.isCompositionEnding || d.commitsWord) continue;
    if (d.wordIndex === undefined || d.charIndex === undefined) continue;
    const target = targetWords[d.wordIndex]?.[d.charIndex];
    if (target === undefined) continue;
    const char = target.toLowerCase();
    if (!COUNTED_CHARS.has(char)) continue;
    const prev = out[char] ?? [0, 0];
    out[char] = [prev[0] + 1, prev[1] + (d.correct === true ? 0 : 1)];
  }
  return out;
}

export type ModeFilter = "all" | Exclude<StatsMode, "zen">;
export type RangeFilter = 25 | 100 | "all";

export function filterResults(
  results: readonly StatsResult[],
  mode: ModeFilter,
  range: RangeFilter,
): StatsResult[] {
  const byMode =
    mode === "all" ? [...results] : results.filter((r) => r.mode === mode);
  return range === "all" ? byMode : byMode.slice(-range);
}

export function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** trailing average over the last `window` points (shorter at the start) */
export function rollingAverage(
  values: readonly number[],
  window = ROLLING_WINDOW,
): number[] {
  return values.map((_, i) =>
    roundTo(average(values.slice(Math.max(0, i - window + 1), i + 1)) ?? 0),
  );
}

/** whole number for display; the chart table, tooltip and summary all use it */
export function formatStat(n: number, kind: "speed" | "accuracy"): string {
  return `${Math.round(n)}${kind === "accuracy" ? "%" : ""}`;
}

/** chart tooltip line, rounded like the table: "wpm: 68" */
export function tooltipLabel(
  label: string | undefined,
  y: number,
  kind: "speed" | "accuracy",
): string {
  return `${label ?? ""}: ${formatStat(y, kind)}`;
}

export function roundTo(n: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export type Tiles = {
  tests: number;
  /** seconds */
  timeTyping: number;
  avgWpm: number | null;
  bestWpm: number | null;
  avgAcc: number | null;
  streak: number;
};

export function tiles(store: StatsStore, now: number): Tiles {
  const recent = store.results.slice(-RECENT_COUNT);
  const pbWpms = Object.values(store.pbs).map((pb) => pb.wpm);
  return {
    tests: store.results.length,
    timeTyping: store.results.reduce((a, r) => a + r.dur, 0),
    avgWpm: average(recent.map((r) => r.wpm)),
    bestWpm: pbWpms.length > 0 ? Math.max(...pbWpms) : null,
    avgAcc: average(recent.map((r) => r.acc)),
    streak: streaks(store.days, now).current,
  };
}

/**
 * "your last 10 average is 8 wpm higher than your first 10." Needs at least
 * two full windows; null otherwise.
 */
export function trendSummary(
  values: readonly number[],
  unit: "wpm" | "%",
): string | null {
  if (values.length < RECENT_COUNT * 2) return null;
  const first = average(values.slice(0, RECENT_COUNT)) ?? 0;
  const last = average(values.slice(-RECENT_COUNT)) ?? 0;
  const diff = Math.round(last - first);
  const what = unit === "wpm" ? "speed" : "accuracy";
  const amount =
    unit === "wpm" ? `${Math.abs(diff)} wpm` : `${Math.abs(diff)}%`;
  if (diff === 0) {
    return `your last ${RECENT_COUNT} tests average the same ${what} as your first ${RECENT_COUNT}.`;
  }
  return `your last ${RECENT_COUNT} tests average ${amount} ${diff > 0 ? "higher" : "lower"} than your first ${RECENT_COUNT}.`;
}

/** days since epoch for a YYYY-MM-DD string; DST and time zone safe */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Math.round(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1) / 86_400_000);
}

function dayFromNumber(n: number): string {
  return new Date(n * 86_400_000).toISOString().slice(0, 10);
}

export type Streaks = { current: number; best: number; last30: number };

/** current streak stays alive until a full day is missed (today or yesterday) */
export function streaks(days: readonly string[], now: number): Streaks {
  const nums = [...new Set(days.map(dayNumber))].sort((a, b) => a - b);
  const today = dayNumber(localDay(now));
  let best = 0;
  let run = 0;
  let prev: number | undefined;
  for (const n of nums) {
    run = prev !== undefined && n === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = n;
  }
  const last = nums.at(-1);
  const current = last !== undefined && today - last <= 1 ? run : 0;
  const last30 = nums.filter(
    (n) => n > today - STRIP_DAYS && n <= today,
  ).length;
  return { current, best, last30 };
}

export type StripDay = { day: string; tests: number; label: string };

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

export function dayLabel(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${d}`;
}

/**
 * the last 30 local days, oldest first. Test counts come from the stored
 * results; a practice day whose results rotated out still shows as active.
 */
export function stripDays(store: StatsStore, now: number): StripDay[] {
  const counts = new Map<string, number>();
  for (const r of store.results) {
    const day = localDay(r.t);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const active = new Set(store.days);
  const today = dayNumber(localDay(now));
  const out: StripDay[] = [];
  for (let n = today - STRIP_DAYS + 1; n <= today; n++) {
    const day = dayFromNumber(n);
    const tests = counts.get(day) ?? (active.has(day) ? 1 : 0);
    const label = `${dayLabel(day)}: ${tests === 0 ? "no tests" : `${tests} test${tests === 1 ? "" : "s"}`}`;
    out.push({ day, tests, label });
  }
  return out;
}

export type WeakKey = { char: string; typed: number; missRate: number };

/**
 * Keys missed more often than the player's own average miss rate (so a
 * steady 2% everywhere shows nothing), min 30 typed, worst first, up to 8.
 */
export function weakKeys(keys: KeyTotals): WeakKey[] {
  const totals = Object.values(keys).reduce(
    (acc, [typed, missed]) => [acc[0] + typed, acc[1] + missed],
    [0, 0],
  );
  const average = totals[0] === 0 ? 0 : totals[1] / totals[0];
  return Object.entries(keys)
    .filter(
      ([, [typed, missed]]) =>
        typed >= WEAK_KEY_MIN_TYPED && missed > 0 && missed / typed > average,
    )
    .map(([char, [typed, missed]]) => ({
      char,
      typed,
      missRate: missed / typed,
    }))
    .sort((a, b) => b.missRate - a.missRate || b.typed - a.typed)
    .slice(0, WEAK_KEY_LIMIT);
}

export function charsTyped(keys: KeyTotals): number {
  return Object.values(keys).reduce((a, [typed]) => a + typed, 0);
}

export type PbSlot = { mode: Exclude<StatsMode, "zen">; mode2: string | null };

export const PB_SLOTS: readonly PbSlot[] = [
  { mode: "time", mode2: "15" },
  { mode: "time", mode2: "30" },
  { mode: "time", mode2: "60" },
  { mode: "time", mode2: "120" },
  { mode: "words", mode2: "10" },
  { mode: "words", mode2: "25" },
  { mode: "words", mode2: "50" },
  { mode: "words", mode2: "100" },
  { mode: "quote", mode2: null },
  { mode: "custom", mode2: null },
];

export type PbCard = PbSlot & {
  best: (StatsPb & { lang: string; punc: boolean; num: boolean }) | null;
};

/** best of every stored variant (language, punctuation, numbers) per slot */
export function pbCards(pbs: StatsStore["pbs"]): PbCard[] {
  return PB_SLOTS.map((slot) => {
    let best: PbCard["best"] = null;
    for (const [key, pb] of Object.entries(pbs)) {
      const [mode, mode2, lang, punc, num] = key.split("|");
      if (mode !== slot.mode) continue;
      if (slot.mode2 !== null && mode2 !== slot.mode2) continue;
      // same rule as the stored best (beatsPb); on a full wpm + accuracy
      // tie the one set first stays, so a later equal run never replaces it
      const tiesFirst =
        best !== null &&
        pb.wpm === best.wpm &&
        pb.acc === best.acc &&
        pb.t < best.t;
      if (best === null || beatsPb(pb, best) || tiesFirst) {
        best = {
          ...pb,
          lang: lang ?? "english",
          punc: punc === "true",
          num: num === "true",
        };
      }
    }
    return { ...slot, best };
  });
}

/** "2m 5s", "1h 3m" */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

/** mode label like "time 30", "words 10", "quote short", "custom" */
export function modeLabel(r: Pick<StatsResult, "mode" | "mode2">): string {
  if (r.mode === "custom" || r.mode === "zen") return r.mode;
  return `${r.mode} ${r.mode2}`;
}
