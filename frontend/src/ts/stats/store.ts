// Personal stats: pure data model (schema, caps, recording rules). No app
// imports so it stays unit-testable; storage glue is in storage.ts and the
// test-logic hook in record.ts. Everything here stays on the device.
import { z } from "zod";

export const STATS_STORAGE_KEY = "puggie-stats";
export const STATS_VERSION = 1;
export const MAX_RESULTS = 1000;
export const MAX_PBS = 200;
export const MAX_DAYS = 400;
export const MAX_KEYS = 96;
/** daily challenge bests kept (one per UTC day) */
export const MAX_DAILY = 400;
export const MAX_STATS_BYTES = 256 * 1024;

export const STATS_MODES = ["time", "words", "quote", "custom", "zen"] as const;
export type StatsMode = (typeof STATS_MODES)[number];

/** quote length groups, indexed by the result's quoteLength (0-3) */
export const QUOTE_GROUPS = ["short", "medium", "long", "thicc"] as const;

/** the only characters weak keys count (letters are lower-cased first) */
export const COUNTED_CHARS = new Set(
  "abcdefghijklmnopqrstuvwxyz0123456789.,;:'\"!?-_()[]{}/\\@#$%&*+=<>`~|^",
);

const finite = z.number().finite();
const nonneg = finite.nonnegative();
const percent = finite.min(0).max(100);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const StatsResultSchema = z
  .object({
    t: nonneg,
    mode: z.enum(STATS_MODES),
    mode2: z.string().min(1).max(20),
    lang: z.string().min(1).max(64),
    punc: z.boolean(),
    num: z.boolean(),
    wpm: nonneg,
    raw: nonneg,
    acc: percent,
    con: percent.nullable(),
    dur: nonneg,
  })
  .strict();
export type StatsResult = z.infer<typeof StatsResultSchema>;

const StatsPbSchema = z
  .object({
    wpm: nonneg,
    raw: nonneg,
    acc: percent,
    con: percent.nullable(),
    t: nonneg,
  })
  .strict();
export type StatsPb = z.infer<typeof StatsPbSchema>;

const KeyTotalsSchema = z.tuple([
  z.number().int().nonnegative(),
  z.number().int().nonnegative(),
]);

const DailyBestSchema = z
  .object({
    wpm: nonneg,
    raw: nonneg,
    acc: percent,
    con: percent.nullable(),
    attempts: z.number().int().positive(),
    t: nonneg,
  })
  .strict();
export type DailyBest = z.infer<typeof DailyBestSchema>;

const maxKeys =
  (max: number) =>
  (record: Record<string, unknown>): boolean =>
    Object.keys(record).length <= max;

export const StatsStoreSchema = z
  .object({
    v: z.literal(STATS_VERSION),
    results: z.array(StatsResultSchema).max(MAX_RESULTS),
    pbs: z
      .record(z.string().max(120), StatsPbSchema)
      .refine(maxKeys(MAX_PBS), "too many pbs"),
    days: z.array(z.string().regex(DAY_RE)).max(MAX_DAYS),
    keys: z
      .record(
        z
          .string()
          .length(1)
          .refine((c) => COUNTED_CHARS.has(c), "not a counted key"),
        KeyTotalsSchema,
      )
      .refine(maxKeys(MAX_KEYS), "too many keys"),
    /** daily challenge best + attempt count per UTC day (no quote id) */
    daily: z
      .record(z.string().regex(DAY_RE), DailyBestSchema)
      .refine(maxKeys(MAX_DAILY), "too many daily entries")
      .optional(),
  })
  // known fields stay strict; unknown top-level keys are split off before
  // this runs (see readStats)
  .strict();
export type StatsStore = z.infer<typeof StatsStoreSchema>;

export type KeyTotals = Record<string, [number, number]>;

export function emptyStats(): StatsStore {
  return { v: STATS_VERSION, results: [], pbs: {}, days: [], keys: {} };
}

export function pbKey(
  r: Pick<StatsResult, "mode" | "mode2" | "lang" | "punc" | "num">,
): string {
  return [r.mode, r.mode2, r.lang, r.punc, r.num].join("|");
}

/** local calendar day (device time zone) as YYYY-MM-DD */
export function localDay(t: number): string {
  const d = new Date(t);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** the stored mode2: quote ids and custom text never leave the result */
export function statsMode2(
  mode: StatsMode,
  mode2: string,
  quoteLength: number | undefined,
): string {
  if (mode === "quote") return QUOTE_GROUPS[quoteLength ?? -1] ?? "any";
  if (mode === "custom" || mode === "zen") return mode;
  return mode2;
}

/** a higher wpm wins; an equal wpm wins on accuracy */
export function beatsPb(r: StatsPb, pb: StatsPb | undefined): boolean {
  if (pb === undefined) return true;
  if (r.wpm !== pb.wpm) return r.wpm > pb.wpm;
  return r.acc > pb.acc;
}

export function statsBytes(store: StatsStore): number {
  return new TextEncoder().encode(JSON.stringify(store)).length;
}

/** drops the oldest results until the store fits `maxBytes` */
export function capBytes(
  store: StatsStore,
  maxBytes = MAX_STATS_BYTES,
): StatsStore {
  let out = store;
  let bytes = statsBytes(out);
  if (bytes <= maxBytes) return out;
  const results = [...out.results];
  // ~110 bytes per result: drop roughly enough at once, then fine-tune
  while (bytes > maxBytes && results.length > 0) {
    const over = Math.ceil((bytes - maxBytes) / 120);
    results.splice(0, Math.max(1, Math.min(over, results.length)));
    out = { ...out, results };
    bytes = statsBytes(out);
  }
  return out;
}

function capPbs(pbs: Record<string, StatsPb>): Record<string, StatsPb> {
  const entries = Object.entries(pbs);
  if (entries.length <= MAX_PBS) return pbs;
  // keep the most recently set bests
  entries.sort((a, b) => b[1].t - a[1].t);
  return Object.fromEntries(entries.slice(0, MAX_PBS));
}

function addDay(days: string[], day: string): string[] {
  if (days.includes(day)) return days;
  return [...days, day].sort().slice(-MAX_DAYS);
}

export function mergeKeys(keys: KeyTotals, add: KeyTotals): KeyTotals {
  const out: KeyTotals = { ...keys };
  for (const [char, [typed, missed]] of Object.entries(add)) {
    const prev = out[char];
    if (prev === undefined && Object.keys(out).length >= MAX_KEYS) continue;
    out[char] = [(prev?.[0] ?? 0) + typed, (prev?.[1] ?? 0) + missed];
  }
  return out;
}

/** adds one finished test: history, best, practice day and key totals */
export function addResult(
  store: StatsStore,
  result: StatsResult,
  keys: KeyTotals = {},
): StatsStore {
  const key = pbKey(result);
  const pb: StatsPb = {
    wpm: result.wpm,
    raw: result.raw,
    acc: result.acc,
    con: result.con,
    t: result.t,
  };
  const pbs = beatsPb(pb, store.pbs[key])
    ? capPbs({ ...store.pbs, [key]: pb })
    : store.pbs;
  return capBytes({
    v: STATS_VERSION,
    results: [...store.results, result].slice(-MAX_RESULTS),
    pbs,
    days: addDay(store.days, localDay(result.t)),
    keys: mergeKeys(store.keys, keys),
    ...(store.daily === undefined ? {} : { daily: store.daily }),
  });
}

/**
 * counts `attempts` daily challenge runs for UTC `day` and keeps the better
 * of `best` and the saved best. Keeps the newest MAX_DAILY days.
 */
export function addDaily(
  store: StatsStore,
  day: string,
  best: StatsPb,
  attempts = 1,
): StatsStore {
  if (!DAY_RE.test(day) || attempts < 1) return store;
  const prev = store.daily?.[day];
  const keep: StatsPb =
    prev === undefined || beatsPb(best, prev)
      ? best
      : {
          wpm: prev.wpm,
          raw: prev.raw,
          acc: prev.acc,
          con: prev.con,
          t: prev.t,
        };
  const entries = Object.entries({
    ...store.daily,
    [day]: { ...keep, attempts: (prev?.attempts ?? 0) + attempts },
  });
  entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return capBytes({
    ...store,
    daily: Object.fromEntries(entries.slice(-MAX_DAILY)),
  });
}

/**
 * top-level keys this build never keeps in puggie-stats: "progress" was
 * written there by an unreleased build and makes older builds (strict schema)
 * read the whole store as empty. Progress lives in "puggie-progress" now.
 */
const DROPPED_KEYS: readonly string[] = ["progress"];

const KNOWN_KEYS = new Set(Object.keys(StatsStoreSchema.shape));

export type StatsRead =
  | { kind: "missing" }
  /** `extra`: unknown top-level keys (a newer build's), kept on write */
  | { kind: "ok"; store: StatsStore; extra: Record<string, unknown> }
  /** saved but not readable (corrupt, newer version): never overwritten */
  | { kind: "unreadable" };

/**
 * reads raw puggie-stats. Known fields are checked as strictly as ever;
 * unknown top-level keys don't fail the read, they're split off into `extra`.
 */
export function readStats(raw: string | null): StatsRead {
  if (raw === null) return { kind: "missing" };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { kind: "unreadable" };
  }
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    return { kind: "unreadable" };
  }
  const known: Record<string, unknown> = {};
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(json)) {
    if (KNOWN_KEYS.has(k)) known[k] = v;
    else if (!DROPPED_KEYS.includes(k)) extra[k] = v;
  }
  const parsed = StatsStoreSchema.safeParse(known);
  return parsed.success
    ? { kind: "ok", store: parsed.data, extra }
    : { kind: "unreadable" };
}

/** puggie-stats JSON: `store` plus the unknown keys it was read with */
export function serializeStats(
  store: StatsStore,
  extra: Record<string, unknown> = {},
): string {
  return JSON.stringify({ ...extra, ...store });
}

/** the stored data, or empty when missing or unreadable (display only) */
export function parseStats(raw: string | null): StatsStore {
  const read = readStats(raw);
  return read.kind === "ok" ? read.store : emptyStats();
}
