// Personal stats: the stats data key, read and written only while the
// personalStats flag is on (record.ts and StatsPage gate on statsEnabled; the
// player's on/off choice is a separate key, see opt-in.ts).
// Reads go to localStorage every time (no cache), so a test finished in one
// tab never overwrites results another tab saved.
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

/**
 * adds one finished test; `dailyDay` (UTC YYYY-MM-DD) also counts it as a
 * daily challenge attempt for that day
 */
export function saveResult(
  result: StatsResult,
  keys: KeyTotals,
  dailyDay?: string,
): boolean {
  return writeStats((store) => {
    const next = addResult(store, result, keys);
    return dailyDay === undefined
      ? next
      : addDaily(next, dailyDay, toPb(result));
  });
}

/** saves daily challenge runs played before keep stats was turned on */
export function saveDailyBest(
  day: string,
  best: StatsPb,
  attempts: number,
): boolean {
  return writeStats((store) => addDaily(store, day, best, attempts));
}

export function toPb(r: StatsPb): StatsPb {
  return { wpm: r.wpm, raw: r.raw, acc: r.acc, con: r.con, t: r.t };
}

/** removes the saved stats only; the keep stats on/off choice stays */
export function resetStats(): void {
  window.localStorage.removeItem(STATS_STORAGE_KEY);
}
