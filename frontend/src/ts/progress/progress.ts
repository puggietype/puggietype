// Progress levels and badges: pure store logic (no app imports). storage.ts
// calls applyProgress on every stats write while the progressLevels flag is
// on; StatsPage reads currentProgress (no write on view).
import { streaks } from "../stats/derive";
import {
  capBytes,
  MAX_BADGES,
  StatsProgress,
  StatsStore,
} from "../stats/store";
import { BADGES, BadgeContext, earnedBadges, QualifyInput } from "./badges";
import { levelFor } from "./levels";

/** what one write earned: shown on the result screen for result `t` */
export type ProgressGain = {
  /** the result's timestamp (CompletedEvent.timestamp) */
  t: number;
  /** the new level, when this test reached one */
  level: number | undefined;
  /** badge ids earned by this test, in BADGES order */
  badges: string[];
};

export function hasProgressData(store: StatsStore): boolean {
  return (
    store.results.length > 0 ||
    store.days.length > 0 ||
    Object.keys(store.daily ?? {}).length > 0
  );
}

/**
 * lifetime tests for a store saved before progress existed: a lower bound
 * from history (results are capped, a practice day had at least one test,
 * daily attempts were finished tests)
 */
export function backfillTests(store: StatsStore): number {
  const dailyAttempts = Object.values(store.daily ?? {}).reduce(
    (sum, d) => sum + d.attempts,
    0,
  );
  return Math.max(store.results.length, store.days.length, dailyAttempts);
}

function contextFor(
  store: StatsStore,
  tests: number,
  now: number,
  results: readonly QualifyInput[],
): BadgeContext {
  return {
    tests,
    bestStreak: streaks(store.days, now).best,
    dailyDays: Object.keys(store.daily ?? {}).length,
    results,
  };
}

/**
 * the saved progress, or (saved before progress existed) one worked out from
 * history. History has no funbox, so backfilled speed and accuracy badges
 * check mode, length and accuracy only. `now` is the earned time for
 * backfilled badges.
 */
export function currentProgress(store: StatsStore, now: number): StatsProgress {
  if (store.progress !== undefined) {
    return {
      tests: Math.max(store.progress.tests, store.results.length),
      badges: store.progress.badges,
    };
  }
  const tests = backfillTests(store);
  const badges: Record<string, number> = {};
  for (const id of earnedBadges(contextFor(store, tests, now, store.results))) {
    badges[id] = now;
  }
  return { tests, badges };
}

/**
 * progress after one stats write: `prev` is the store before it, `next` the
 * store after it. `added` is the finished test the write added (counts one
 * test and is checked for the speed and accuracy badges); without it (daily
 * bests saved later) only the counts are re-checked. Anything earned from
 * history before this write is backfill: kept, never reported as a gain.
 */
export function applyProgress(
  prev: StatsStore,
  next: StatsStore,
  now: number,
  added?: QualifyInput,
): { store: StatsStore; gain: ProgressGain } {
  const before = currentProgress(prev, now);
  const tests = Math.max(
    before.tests + (added === undefined ? 0 : 1),
    next.results.length,
  );
  const ids = earnedBadges(
    contextFor(next, tests, now, added === undefined ? [] : [added]),
  );
  const badges: Record<string, number> = { ...before.badges };
  const gained: string[] = [];
  for (const id of ids) {
    if (badges[id] !== undefined) continue;
    if (Object.keys(badges).length >= MAX_BADGES) break;
    badges[id] = now;
    gained.push(id);
  }
  const levelBefore = levelFor(before.tests);
  const levelAfter = levelFor(tests);
  return {
    store: capBytes({ ...next, progress: { tests, badges } }),
    gain: {
      t: now,
      level: levelAfter > levelBefore ? levelAfter : undefined,
      badges: gained,
    },
  };
}

export function hasGain(gain: ProgressGain): boolean {
  return gain.level !== undefined || gain.badges.length > 0;
}

/** BADGES with earned state, for the /stats grid */
export function badgeStates(
  progress: StatsProgress,
): { id: string; earned: boolean }[] {
  return BADGES.map((b) => ({
    id: b.id,
    earned: progress.badges[b.id] !== undefined,
  }));
}
