// Personal stats: the stats data key, read and written only while the
// personalStats flag is on (record.ts and StatsPage gate on statsEnabled; the
// player's on/off choice is a separate key, see opt-in.ts).
// Reads go to localStorage every time (no cache), so a test finished in one
// tab never overwrites results another tab saved.
import type { QualifyInput } from "../progress/badges";
import {
  applyProgress,
  hasGain,
  hasProgressData,
  ProgressGain,
} from "../progress/progress";
import { progressEnabled, setLastProgressGain } from "../progress/state";
import { showErrorNotification } from "../states/notifications";
import {
  addDaily,
  addResult,
  KeyTotals,
  parseStats,
  STATS_STORAGE_KEY,
  StatsPb,
  StatsResult,
  StatsStore,
  StatsStoreSchema,
} from "./store";

export function loadStats(): StatsStore {
  try {
    return parseStats(window.localStorage.getItem(STATS_STORAGE_KEY));
  } catch {
    return parseStats(null);
  }
}

function writeStats(update: (store: StatsStore) => StatsStore): boolean {
  try {
    const next = StatsStoreSchema.parse(update(loadStats()));
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(next));
    return true;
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
  const saved = writeStats((store) => {
    const added = addResult(store, result, keys);
    const next =
      dailyDay === undefined ? added : addDaily(added, dailyDay, toPb(result));
    if (!progressEnabled()) return next;
    const out = applyProgress(store, next, result.t, { ...result, ...extra });
    gain = out.gain;
    return out.store;
  });
  if (saved && gain !== undefined && hasGain(gain)) setLastProgressGain(gain);
  return saved;
}

/** saves daily challenge runs played before keep stats was turned on */
export function saveDailyBest(
  day: string,
  best: StatsPb,
  attempts: number,
): boolean {
  return writeStats((store) => {
    const next = addDaily(store, day, best, attempts);
    // counts only (daily days): no result to check, nothing to report
    return progressEnabled()
      ? applyProgress(store, next, Date.now()).store
      : next;
  });
}

/**
 * keep stats turned on: saves progress worked out from stats saved before
 * progress existed. Not on page view; nothing to do for an empty store.
 */
export function persistProgressBackfill(): void {
  if (!progressEnabled()) return;
  const store = loadStats();
  if (store.progress !== undefined || !hasProgressData(store)) return;
  writeStats((s) =>
    s.progress === undefined ? applyProgress(s, s, Date.now()).store : s,
  );
}

export function toPb(r: StatsPb): StatsPb {
  return { wpm: r.wpm, raw: r.raw, acc: r.acc, con: r.con, t: r.t };
}

/**
 * removes the saved stats (incl. levels and badges) only; the keep stats
 * on/off choice stays
 */
export function resetStats(): void {
  window.localStorage.removeItem(STATS_STORAGE_KEY);
  setLastProgressGain(null);
}
