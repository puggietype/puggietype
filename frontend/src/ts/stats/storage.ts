// Personal stats: the one localStorage key, read and written only while the
// personalStats flag is on (record.ts and StatsPage gate on statsEnabled).
import { LocalStorageWithSchema } from "../utils/local-storage-with-schema";
import {
  addResult,
  emptyStats,
  KeyTotals,
  STATS_STORAGE_KEY,
  StatsResult,
  StatsStore,
  StatsStoreSchema,
} from "./store";

const storage = new LocalStorageWithSchema<StatsStore>({
  key: STATS_STORAGE_KEY,
  schema: StatsStoreSchema,
  fallback: emptyStats(),
});

export function loadStats(): StatsStore {
  return storage.get();
}

export function saveResult(result: StatsResult, keys: KeyTotals): boolean {
  return storage.set(addResult(storage.get(), result, keys));
}

export function resetStats(): void {
  storage.remove();
}
