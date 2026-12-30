// Progress levels: pure level math from lifetime finished tests (no app
// imports). Level 1 at 0 tests; the step to the next level grows by one each
// level (2, 3, 4, ...), with no cap.

/** lifetime tests needed to reach `level` (level 1 needs 0) */
export function testsToReach(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return ((n - 1) * (n + 2)) / 2;
}

/** the level for `tests` lifetime finished tests */
export function levelFor(tests: number): number {
  const t = Math.max(0, Math.floor(Number.isFinite(tests) ? tests : 0));
  // inverse of testsToReach, then fix any float rounding
  let n = Math.max(1, Math.floor((-1 + Math.sqrt(9 + 8 * t)) / 2));
  while (testsToReach(n + 1) <= t) n++;
  while (n > 1 && testsToReach(n) > t) n--;
  return n;
}

export type LevelProgress = {
  level: number;
  tests: number;
  /** tests done since reaching `level` */
  done: number;
  /** tests from `level` to the next level */
  needed: number;
};

export function levelProgress(tests: number): LevelProgress {
  const t = Math.max(0, Math.floor(Number.isFinite(tests) ? tests : 0));
  const level = levelFor(t);
  const start = testsToReach(level);
  return {
    level,
    tests: t,
    done: t - start,
    needed: testsToReach(level + 1) - start,
  };
}
