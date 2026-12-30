// Progress levels and badges: pure logic (no app imports). storage.ts calls
// applyProgress on every stats write while the progressLevels flag is on and
// saves the result to puggie-progress; StatsPage reads currentProgress (no
// write on view). See saved.ts for how it's linked to puggie-stats.
import { streaks } from "../stats/derive";
import type { StatsStore } from "../stats/store";
import { BADGES, BadgeContext, earnedBadges, QualifyInput } from "./badges";
import { levelFor } from "./levels";
import {
  MAX_BADGES,
  newestResult,
  PROGRESS_VERSION,
  resultsSince,
  SavedProgress,
} from "./saved";

/** lifetime finished tests and earned badge id -> time earned */
export type LifetimeProgress = {
  tests: number;
  badges: Record<string, number>;
};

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

function addEarned(
  badges: Record<string, number>,
  ids: readonly string[],
  now: number,
): string[] {
  const added: string[] = [];
  for (const id of ids) {
    if (badges[id] !== undefined) continue;
    if (Object.keys(badges).length >= MAX_BADGES) break;
    badges[id] = now;
    added.push(id);
  }
  return added;
}

/**
 * progress for `store`: `saved` (puggie-progress) when it belongs to this
 * history, plus tests added since without progress (an older build); else
 * worked out from history alone. History has no funbox, so badges from it
 * check mode, length and accuracy only. `now` is the earned time for badges
 * found in history.
 */
export function currentProgress(
  store: StatsStore,
  saved: SavedProgress | undefined,
  now: number,
): LifetimeProgress {
  const since = saved === undefined ? undefined : resultsSince(saved, store);
  if (saved === undefined || since === undefined) {
    const tests = backfillTests(store);
    const badges: Record<string, number> = {};
    addEarned(
      badges,
      earnedBadges(contextFor(store, tests, now, store.results)),
      now,
    );
    return { tests, badges };
  }
  const tests = Math.max(saved.tests + since.length, store.results.length);
  const badges = { ...saved.badges };
  // counts, streaks and daily days from the whole store; speed and accuracy
  // only from the results not checked yet
  addEarned(badges, earnedBadges(contextFor(store, tests, now, since)), now);
  return { tests, badges };
}

/**
 * progress after one stats write: `prev` is the store before it (with its
 * `saved` progress), `next` the store after it. `added` is the finished test
 * the write added (counts one test and is checked for the speed and accuracy
 * badges); without it (daily bests saved later) only the counts are
 * re-checked. Anything earned from history before this write is backfill:
 * kept, never reported as a gain. `saved` is undefined when `next` has no
 * results to link it to (nothing to save).
 */
export function applyProgress(
  prev: StatsStore,
  saved: SavedProgress | undefined,
  next: StatsStore,
  now: number,
  added?: QualifyInput,
): { saved: SavedProgress | undefined; gain: ProgressGain } {
  const before = currentProgress(prev, saved, now);
  const tests = Math.max(
    before.tests + (added === undefined ? 0 : 1),
    next.results.length,
  );
  const badges: Record<string, number> = { ...before.badges };
  const gained = addEarned(
    badges,
    earnedBadges(
      contextFor(next, tests, now, added === undefined ? [] : [added]),
    ),
    now,
  );
  const levelBefore = levelFor(before.tests);
  const levelAfter = levelFor(tests);
  const last = newestResult(next);
  return {
    saved:
      last === undefined
        ? undefined
        : {
            v: PROGRESS_VERSION,
            tests,
            badges,
            last: { t: last.t, wpm: last.wpm },
          },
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
  progress: LifetimeProgress,
): { id: string; earned: boolean }[] {
  return BADGES.map((b) => ({
    id: b.id,
    earned: progress.badges[b.id] !== undefined,
  }));
}
