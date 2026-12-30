// Personal stats: the stats data key ("puggie-stats") and, progressLevels on,
// levels and badges ("puggie-progress", see progress/saved.ts). Read and
// written only while the personalStats flag is on (record.ts and StatsPage
// gate on statsEnabled; the player's on/off choice is a separate key, see
// opt-in.ts). Both are written in the same calls, never on page view.
// Reads go to localStorage every time (no cache), so a test finished in one
// tab never overwrites results another tab saved.
import type { QualifyInput } from "../progress/badges";
import {
  applyProgress,
  currentProgress,
  hasGain,
  ProgressGain,
  LifetimeProgress,
} from "../progress/progress";
import {
  PROGRESS_STORAGE_KEY,
  readProgress,
  resultsSince,
  SavedProgress,
} from "../progress/saved";
import { progressEnabled, setLastProgressGain } from "../progress/state";
import { showErrorNotification } from "../states/notifications";
import {
  addDaily,
  addResult,
  emptyStats,
  KeyTotals,
  readStats,
  serializeStats,
  STATS_STORAGE_KEY,
  StatsPb,
  StatsRead,
  StatsResult,
  StatsStore,
  StatsStoreSchema,
} from "./store";

function readStatsItem(): StatsRead {
  try {
    return readStats(window.localStorage.getItem(STATS_STORAGE_KEY));
  } catch {
    return { kind: "missing" };
  }
}

/** the saved stats; empty when missing or unreadable */
export function loadStats(): StatsStore {
  const read = readStatsItem();
  return read.kind === "ok" ? read.store : emptyStats();
}

/** puggie-stats is saved but this build can't read it (never overwritten) */
export function isStatsUnreadable(): boolean {
  return readStatsItem().kind === "unreadable";
}

function removeProgress(): void {
  try {
    window.localStorage.removeItem(PROGRESS_STORAGE_KEY);
  } catch {
    // nothing saved, or storage is off
  }
}

/**
 * puggie-progress for `store`, when it belongs to it. Read only: stale (stats
 * reset or replaced, or missing) or corrupt progress is ignored here and
 * replaced or removed by the next write (a finished test, keep stats turned
 * on, reset). A newer build's record is never written.
 */
function loadSavedProgress(
  store: StatsStore,
  statsMissing: boolean,
): { saved: SavedProgress | undefined; writable: boolean } {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
  } catch {
    return { saved: undefined, writable: false };
  }
  const read = readProgress(raw);
  if (read.kind === "newer") return { saved: undefined, writable: false };
  if (read.kind === "missing") return { saved: undefined, writable: true };
  if (
    read.kind === "corrupt" ||
    statsMissing ||
    resultsSince(read.saved, store) === undefined
  ) {
    return { saved: undefined, writable: true };
  }
  return { saved: read.saved, writable: true };
}

/** levels and badges for `store` (the saved stats), read only */
export function loadProgress(store: StatsStore, now: number): LifetimeProgress {
  const read = readStatsItem();
  const { saved } = loadSavedProgress(store, read.kind === "missing");
  return currentProgress(store, saved, now);
}

/** after puggie-stats is saved: a failure here never undoes that */
function writeProgress(saved: SavedProgress | undefined): void {
  if (saved === undefined) {
    removeProgress();
    return;
  }
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(saved));
  } catch (e) {
    // the old record (if any) still links to this history: tests since are
    // counted on the next write
    console.error("could not save progress", e);
  }
}

let unreadableNoted = false;

type ProgressUpdate = (
  prev: StatsStore,
  saved: SavedProgress | undefined,
  next: StatsStore,
) => SavedProgress | undefined;

/**
 * saves puggie-stats, then (progressLevels on) puggie-progress. Unknown
 * top-level keys in puggie-stats are kept; saved stats this build can't read
 * are never replaced (reset my stats clears them).
 */
function writeStats(
  update: (store: StatsStore) => StatsStore,
  progress?: ProgressUpdate,
): boolean {
  const read = readStatsItem();
  if (read.kind === "unreadable") {
    console.error("could not save stats: saved stats can't be read");
    if (!unreadableNoted) {
      unreadableNoted = true;
      showErrorNotification(
        "your stats could not be saved: the stats saved on this device can't be read. reset my stats to start over.",
      );
    }
    return false;
  }
  const prev = read.kind === "ok" ? read.store : emptyStats();
  let next: StatsStore;
  try {
    next = StatsStoreSchema.parse(update(prev));
    window.localStorage.setItem(
      STATS_STORAGE_KEY,
      serializeStats(next, read.kind === "ok" ? read.extra : {}),
    );
  } catch (e) {
    const full = e instanceof Error && e.message.includes("exceeded the quota");
    console.error("could not save stats", e);
    showErrorNotification(
      full
        ? "your stats could not be saved: local storage is full."
        : "your stats could not be saved.",
    );
    return false;
  }
  if (progress !== undefined && progressEnabled()) {
    const { saved, writable } = loadSavedProgress(
      prev,
      read.kind === "missing",
    );
    if (writable) writeProgress(progress(prev, saved, next));
  } else if (read.kind === "missing") {
    // a new history: progress from an old one must never reattach
    removeProgress();
  }
  return true;
}

/** what record.ts knows about a result beyond the stored fields */
export type ResultExtra = Pick<QualifyInput, "funbox" | "bailedOut">;

/**
 * adds one finished test; `dailyDay` (UTC YYYY-MM-DD) also counts it as a
 * daily challenge attempt for that day. With progressLevels on it also counts
 * the test for levels and badges; what it earned goes to lastProgressGain.
 */
export function saveResult(
  result: StatsResult,
  keys: KeyTotals,
  dailyDay?: string,
  extra: ResultExtra = {},
): boolean {
  let gain: ProgressGain | undefined;
  const saved = writeStats(
    (store) => {
      const added = addResult(store, result, keys);
      return dailyDay === undefined
        ? added
        : addDaily(added, dailyDay, toPb(result));
    },
    (prev, progress, next) => {
      const out = applyProgress(prev, progress, next, result.t, {
        ...result,
        ...extra,
      });
      gain = out.gain;
      return out.saved;
    },
  );
  if (saved && gain !== undefined && hasGain(gain)) setLastProgressGain(gain);
  return saved;
}

/** saves daily challenge runs played before keep stats was turned on */
export function saveDailyBest(
  day: string,
  best: StatsPb,
  attempts: number,
): boolean {
  return writeStats(
    (store) => addDaily(store, day, best, attempts),
    // counts only (daily days): no result to check, nothing to report
    (prev, progress, next) =>
      applyProgress(prev, progress, next, Date.now()).saved,
  );
}

/**
 * keep stats turned on: saves progress worked out from stats saved before
 * progress existed (or added by an older build). Writes puggie-progress
 * only; not on page view; nothing to do without saved results.
 */
export function persistProgressBackfill(): void {
  if (!progressEnabled()) return;
  const read = readStatsItem();
  if (read.kind !== "ok" || read.store.results.length === 0) return;
  const { saved, writable } = loadSavedProgress(read.store, false);
  if (!writable) return;
  if (saved !== undefined && resultsSince(saved, read.store)?.length === 0) {
    return;
  }
  writeProgress(applyProgress(read.store, saved, read.store, Date.now()).saved);
}

export function toPb(r: StatsPb): StatsPb {
  return { wpm: r.wpm, raw: r.raw, acc: r.acc, con: r.con, t: r.t };
}

/**
 * removes the saved stats and levels and badges only (also stats this build
 * couldn't read); the keep stats on/off choice stays
 */
export function resetStats(): void {
  window.localStorage.removeItem(STATS_STORAGE_KEY);
  removeProgress();
  unreadableNoted = false;
  setLastProgressGain(null);
}
