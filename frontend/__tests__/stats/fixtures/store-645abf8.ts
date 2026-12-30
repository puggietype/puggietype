// A verbatim copy of the puggie-stats schema from 645abf8 (the last build
// before progress levels; it rejects any unknown top-level key). Never
// update it: stats written by this build must keep parsing with it.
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
  .strict();
export type StatsStore = z.infer<typeof StatsStoreSchema>;

/** the 645abf8 read, minus its "read as empty" fallback (so a test sees why) */
export function parse645abf8(
  raw: string,
): ReturnType<typeof StatsStoreSchema.safeParse> {
  return StatsStoreSchema.safeParse(JSON.parse(raw));
}
