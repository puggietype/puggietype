import { describe, expect, it } from "vitest";

import {
  levelFor,
  levelProgress,
  testsToReach,
} from "../../src/ts/progress/levels";

describe("progress levels", () => {
  it("tests to reach each level: (n-1)(n+2)/2", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(testsToReach)).toEqual([
      0, 2, 5, 9, 14, 20, 27, 35, 44, 54,
    ]);
    for (let n = 2; n < 200; n++) {
      expect(testsToReach(n)).toBe(((n - 1) * (n + 2)) / 2);
      // each step is one test longer than the last
      expect(testsToReach(n + 1) - testsToReach(n)).toBe(n + 1);
    }
  });

  it("level for a test count", () => {
    const cases: [number, number][] = [
      [0, 1],
      [1, 1],
      [2, 2],
      [4, 2],
      [5, 3],
      [8, 3],
      [9, 4],
      [14, 5],
      [19, 5],
      [20, 6],
      [27, 7],
      [35, 8],
      [44, 9],
      [53, 9],
      [54, 10],
      [65, 11],
    ];
    for (const [tests, level] of cases) expect(levelFor(tests)).toBe(level);
  });

  it("no cap, and exact at every boundary", () => {
    for (let n = 1; n < 2000; n++) {
      expect(levelFor(testsToReach(n))).toBe(n);
      if (n > 1) expect(levelFor(testsToReach(n) - 1)).toBe(n - 1);
    }
    expect(levelFor(1_000_000)).toBeGreaterThan(1000);
  });

  it("bad input reads as 0 tests", () => {
    expect(levelFor(-5)).toBe(1);
    expect(levelFor(Number.NaN)).toBe(1);
    expect(levelFor(2.9)).toBe(2);
  });

  it("progress to the next level", () => {
    expect(levelProgress(0)).toEqual({
      level: 1,
      tests: 0,
      done: 0,
      needed: 2,
    });
    expect(levelProgress(7)).toEqual({
      level: 3,
      tests: 7,
      done: 2,
      needed: 4,
    });
    expect(levelProgress(54)).toEqual({
      level: 10,
      tests: 54,
      done: 0,
      needed: 11,
    });
  });
});
