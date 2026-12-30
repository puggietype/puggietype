// Progress levels: the "puggie-progress" record (pure, no app imports). Kept
// apart from puggie-stats so older builds, which parse puggie-stats strictly,
// never see it. It's linked to the stats history it was worked out from by
// `last`, the newest puggie-stats result at the time it was written:
// - that result is still in puggie-stats: same history. Results after it
//   were added without progress (an older build, or progressLevels off) and
//   are counted on top.
// - it's gone (stats reset or replaced, by any build or tab): stale. It's
//   ignored on read (never removed on page view), replaced or removed on
//   the next write, and progress is worked out from history again.
// The newest result only rolls off when 1000+ tests are added without
// progress; that also reads as stale (never reattach to the wrong history).
import { z } from "zod";

import type { StatsResult, StatsStore } from "../stats/store";

export const PROGRESS_STORAGE_KEY = "puggie-progress";
export const PROGRESS_VERSION = 1;
/** earned badge ids kept (more than the current set, for future badges) */
export const MAX_BADGES = 64;

const nonneg = z.number().finite().nonnegative();

const SavedProgressSchema = z
  .object({
    v: z.literal(PROGRESS_VERSION),
    /** lifetime finished tests (results are capped) */
    tests: z.number().int().nonnegative(),
    /** earned badge id -> time earned; not an enum so newer ids still parse */
    badges: z
      .record(z.string().regex(/^[a-z0-9-]{1,32}$/), nonneg)
      .refine((b) => Object.keys(b).length <= MAX_BADGES, "too many badges"),
    /** the newest puggie-stats result this was worked out from */
    last: z.object({ t: nonneg, wpm: nonneg }).strict(),
  })
  // a field a newer build of the same version adds is dropped, not a failure
  .strip();
export type SavedProgress = z.infer<typeof SavedProgressSchema>;

export type ProgressRead =
  | { kind: "missing" }
  | { kind: "ok"; saved: SavedProgress }
  /** a newer build's record: shown from history, never overwritten */
  | { kind: "newer" }
  /** corrupt: ignored, replaced on the next write */
  | { kind: "corrupt" };

export function readProgress(raw: string | null): ProgressRead {
  if (raw === null) return { kind: "missing" };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { kind: "corrupt" };
  }
  const parsed = SavedProgressSchema.safeParse(json);
  if (parsed.success) return { kind: "ok", saved: parsed.data };
  const v = (json as { v?: unknown } | null)?.v;
  return typeof v === "number" && v > PROGRESS_VERSION
    ? { kind: "newer" }
    : { kind: "corrupt" };
}

export function newestResult(store: StatsStore): StatsResult | undefined {
  return store.results[store.results.length - 1];
}

/**
 * results in `store` added after `saved` was written, or undefined when
 * `saved` belongs to another (reset or replaced) history
 */
export function resultsSince(
  saved: SavedProgress,
  store: StatsStore,
): readonly StatsResult[] | undefined {
  const { results } = store;
  for (let i = results.length - 1; i >= 0; i--) {
    const r = results[i] as StatsResult;
    if (r.t === saved.last.t && r.wpm === saved.last.wpm) {
      return results.slice(i + 1);
    }
  }
  return undefined;
}
