// Personal stats: the stats data key, read and written only while the
// personalStats flag is on (record.ts and StatsPage gate on statsEnabled; the
// player's on/off choice is a separate key, see opt-in.ts).
// Reads go to localStorage every time (no cache), so a test finished in one
// tab never overwrites results another tab saved.
import { showErrorNotification } from "../states/notifications";
import {
  addResult,
  KeyTotals,
  parseStats,
  STATS_STORAGE_KEY,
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

export function saveResult(result: StatsResult, keys: KeyTotals): boolean {
  try {
    const next = StatsStoreSchema.parse(addResult(loadStats(), result, keys));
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

/** removes the saved stats only; the keep stats on/off choice stays */
export function resetStats(): void {
  window.localStorage.removeItem(STATS_STORAGE_KEY);
}
