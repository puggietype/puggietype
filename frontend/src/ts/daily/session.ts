// Daily challenge: best + attempts per UTC day. Always kept in memory for
// this tab; saved to "puggie-stats" only while keep stats is on (and never in
// the kids flow, see statsEnabled). No new storage keys.
import { createEffect, createRoot, createSignal, on } from "solid-js";

import { statsEnabled } from "../stats/enabled";
import { isStatsOptIn, readStatsOptIn, setStatsOptIn } from "../stats/opt-in";
import { loadStats, saveDailyBest, toPb } from "../stats/storage";
import { beatsPb, StatsPb } from "../stats/store";

type SessionDay = {
  best: StatsPb;
  attempts: number;
  /** attempts already in puggie-stats */
  saved: number;
};

export type DailyStatus = { best: StatsPb | undefined; attempts: number };

export type DailyRun = {
  day: string;
  /** the result's timestamp, matches CompletedEvent.timestamp */
  t: number;
  wpm: number;
  acc: number;
  attempt: number;
  /** the best run today so far (incl. a first run) */
  bestToday: boolean;
  /** beat an earlier run today */
  newBest: boolean;
};

const [sessionDays, setSessionDays] = createSignal<
  Readonly<Record<string, SessionDay>>
>({});
// bumped after puggie-stats changes so reactive readers re-read it
const [storeVersion, setStoreVersion] = createSignal(0);
const [lastDailyRun, setLastDailyRun] = createSignal<DailyRun | null>(null);
// per day, in play order: `record` callbacks of runs played while keep stats
// was off. Replayed by persistSessionDaily so the full result (stats, streak,
// keys, daily) lands in puggie-stats, not just the daily best.
let pendingRecords = new Map<string, (() => boolean)[]>();

export { lastDailyRun };

/** reactive: daily bests go to puggie-stats */
export function isDailySaved(): boolean {
  return statsEnabled() && isStatsOptIn();
}

/** reactive: best and attempts for a UTC day */
export function getDailyStatus(day: string): DailyStatus {
  storeVersion();
  const session = sessionDays()[day];
  if (isDailySaved()) {
    const saved = loadStats().daily?.[day];
    if (saved !== undefined) {
      return { best: toPb(saved), attempts: saved.attempts };
    }
  }
  return session === undefined
    ? { best: undefined, attempts: 0 }
    : { best: session.best, attempts: session.attempts };
}

/**
 * notes one finished daily run. `record` saves it to puggie-stats (when
 * allowed) and returns whether it did.
 */
export function recordDailyRun(
  day: string,
  pb: StatsPb,
  record: () => boolean,
): DailyRun {
  const prior = getDailyStatus(day);
  const saved = record();
  const session = sessionDays()[day];
  setSessionDays((days) => ({
    ...days,
    [day]: {
      best:
        session === undefined || beatsPb(pb, session.best) ? pb : session.best,
      attempts: (session?.attempts ?? 0) + 1,
      saved: (session?.saved ?? 0) + (saved ? 1 : 0),
    },
  }));
  if (saved) {
    setStoreVersion((v) => v + 1);
  } else {
    pendingRecords.set(day, [...(pendingRecords.get(day) ?? []), record]);
  }
  const beats = beatsPb(pb, prior.best);
  const run: DailyRun = {
    day,
    t: pb.t,
    wpm: pb.wpm,
    acc: pb.acc,
    attempt: prior.attempts + 1,
    bestToday: beats,
    newBest: beats && prior.best !== undefined,
  };
  setLastDailyRun(run);
  return run;
}

/** saves this tab's not yet saved daily runs (after keep stats turns on) */
export function persistSessionDaily(): void {
  if (!statsEnabled() || !readStatsOptIn()) return;
  const days = sessionDays();
  const next: Record<string, SessionDay> = { ...days };
  let changed = false;
  for (const [day, s] of Object.entries(days)) {
    let saved = s.saved;
    // full results first; a failed one stays pending for the next try
    const pending = (pendingRecords.get(day) ?? []).filter((record) => {
      if (!record()) return true;
      saved++;
      return false;
    });
    if (pending.length > 0) pendingRecords.set(day, pending);
    else pendingRecords.delete(day);
    // runs with no callback left: just the daily best and attempts
    const unsaved = s.attempts - saved - pending.length;
    if (unsaved > 0 && saveDailyBest(day, s.best, unsaved)) saved += unsaved;
    if (saved !== s.saved) {
      next[day] = { ...s, saved };
      changed = true;
    }
  }
  if (!changed) return;
  setSessionDays(next);
  setStoreVersion((v) => v + 1);
}

/** the result banner's one-click keep stats */
export function keepDailyStats(): void {
  setStatsOptIn(true);
  persistSessionDaily();
}

/** reset my stats, or another reason to re-read puggie-stats */
export function refreshDailyStore(): void {
  setStoreVersion((v) => v + 1);
}

/** tests only */
export function __resetDailySession(): void {
  setSessionDays({});
  pendingRecords = new Map();
  setLastDailyRun(null);
  setStoreVersion((v) => v + 1);
}

// keep stats turned on anywhere (stats page, Settings, another tab): save
// what this tab played
createRoot(() => {
  createEffect(
    on(
      isStatsOptIn,
      (on) => {
        if (on) persistSessionDaily();
      },
      { defer: true },
    ),
  );
});
