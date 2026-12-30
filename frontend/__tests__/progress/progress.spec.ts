import { describe, expect, it } from "vitest";

import {
  applyProgress,
  backfillTests,
  currentProgress,
  hasProgressData,
} from "../../src/ts/progress/progress";
import {
  addDaily,
  addResult,
  emptyStats,
  MAX_RESULTS,
  parseStats,
  StatsResult,
  StatsStore,
} from "../../src/ts/stats/store";

const T = new Date(2026, 11, 20, 12).getTime();
const DAY_MS = 86_400_000;

const res = (over: Partial<StatsResult> = {}): StatsResult => ({
  t: T,
  mode: "words",
  mode2: "10",
  lang: "english",
  punc: false,
  num: false,
  wpm: 50,
  raw: 52,
  acc: 96,
  con: 80,
  dur: 10,
  ...over,
});

const pb = { wpm: 50, raw: 52, acc: 96, con: 80, t: T };

function withResults(n: number, over: Partial<StatsResult> = {}): StatsStore {
  let s = emptyStats();
  for (let i = 0; i < n; i++) s = addResult(s, res({ t: T + i, ...over }));
  return s;
}

describe("progress store", () => {
  it("old data without progress still parses", () => {
    const old = withResults(3);
    expect(old.progress).toBeUndefined();
    expect(parseStats(JSON.stringify(old))).toEqual(old);
  });

  it("progress round-trips and keeps unknown (future) badge ids", () => {
    const s: StatsStore = {
      ...withResults(1),
      progress: { tests: 5, badges: { "first-paw": T, "some-new-badge": T } },
    };
    expect(parseStats(JSON.stringify(s))).toEqual(s);
    // a future field inside progress is dropped, not a parse failure
    const raw = structuredClone(s) as unknown as Record<string, unknown>;
    (raw["progress"] as Record<string, unknown>)["xp"] = 3;
    expect(parseStats(JSON.stringify(raw)).progress).toEqual(s.progress);
  });

  it("bad progress data reads as empty, like any bad data", () => {
    const s = { ...withResults(1), progress: { tests: -1, badges: {} } };
    expect(parseStats(JSON.stringify(s))).toEqual(emptyStats());
    const t = { ...withResults(1), progress: { tests: 1, badges: { X: 1 } } };
    expect(parseStats(JSON.stringify(t))).toEqual(emptyStats());
  });

  it("addResult and addDaily keep progress", () => {
    const s: StatsStore = {
      ...emptyStats(),
      progress: { tests: 9, badges: { "first-paw": T } },
    };
    expect(addResult(s, res()).progress).toEqual(s.progress);
    expect(addDaily(s, "2026-12-20", pb).progress).toEqual(s.progress);
  });

  it("backfill: lifetime tests from history, a lower bound", () => {
    expect(backfillTests(emptyStats())).toBe(0);
    expect(hasProgressData(emptyStats())).toBe(false);
    const s = withResults(4);
    expect(backfillTests(s)).toBe(4);
    // daily attempts saved without full results still count
    const d = addDaily(s, "2026-12-20", pb, 7);
    expect(backfillTests(d)).toBe(7);
    // more practice days than results kept (results rolled off)
    expect(
      backfillTests({ ...emptyStats(), days: ["2026-01-01", "2026-01-02"] }),
    ).toBe(2);
  });

  it("backfill: badges from saved results, days and daily entries", () => {
    let s = withResults(15);
    s = addResult(
      s,
      res({ t: T + DAY_MS, mode: "time", mode2: "60", acc: 99, wpm: 65 }),
    );
    s = addResult(s, res({ t: T + 2 * DAY_MS }));
    s = addDaily(s, "2026-12-20", pb);
    const p = currentProgress(s, T + 3 * DAY_MS);
    expect(p.tests).toBe(17);
    expect(Object.keys(p.badges).sort()).toEqual(
      [
        "daily-debut",
        "first-paw",
        "speedy-paws",
        "steady-paws",
        "three-in-a-row",
        "warming-up",
      ].sort(),
    );
    // saved progress wins over history
    const saved = { ...s, progress: { tests: 500, badges: {} } };
    expect(currentProgress(saved, T)).toEqual({ tests: 500, badges: {} });
  });

  it("a new test: counts one, reports only what it earned", () => {
    const prev = withResults(1);
    const r = res({ t: T + 10, mode: "time", mode2: "30", acc: 100 });
    const { store, gain } = applyProgress(prev, addResult(prev, r), r.t, r);
    expect(store.progress?.tests).toBe(2);
    // first paw came from history (backfill): not reported
    expect(gain).toEqual({
      t: r.t,
      level: 2,
      badges: ["steady-paws", "flawless"],
    });
    expect(Object.keys(store.progress?.badges ?? {})).toContain("first-paw");
  });

  it("backfill never floods: big history, one more test, no badge note", () => {
    const prev = withResults(100, {
      mode: "time",
      mode2: "60",
      acc: 100,
      wpm: 100,
    });
    const r = res({ t: T + 1000 });
    const { store, gain } = applyProgress(prev, addResult(prev, r), r.t, r);
    expect(gain.badges).toEqual([]);
    expect(gain.level).toBeUndefined();
    expect(store.progress?.tests).toBe(101);
    expect(Object.keys(store.progress?.badges ?? {})).toEqual(
      expect.arrayContaining(["regular", "flawless", "flying-paws"]),
    );
  });

  it("a brand new player's first test earns first paw", () => {
    const prev = emptyStats();
    const r = res();
    const { gain } = applyProgress(prev, addResult(prev, r), r.t, r);
    expect(gain).toEqual({ t: r.t, level: undefined, badges: ["first-paw"] });
  });

  it("badges and lifetime count outlive the history caps", () => {
    let s = withResults(MAX_RESULTS);
    s = applyProgress(s, s, T).store;
    expect(s.progress?.tests).toBe(MAX_RESULTS);
    for (let i = 0; i < 5; i++) {
      const r = res({ t: T + 5000 + i });
      s = applyProgress(s, addResult(s, r), r.t, r).store;
    }
    expect(s.results).toHaveLength(MAX_RESULTS);
    expect(s.progress?.tests).toBe(MAX_RESULTS + 5);
    // history rolled off entirely: badges stay
    const rolled = { ...s, results: [], days: [] };
    expect(Object.keys(currentProgress(rolled, T).badges)).toContain(
      "paw-parade",
    );
  });

  it("speed badge needs the live result's funbox and bail info", () => {
    const prev = withResults(1);
    const r = res({ t: T + 1, mode: "time", mode2: "60", acc: 100, wpm: 100 });
    const next = addResult(prev, r);
    expect(
      applyProgress(prev, next, r.t, { ...r, funbox: ["mirror"] }).gain.badges,
    ).toEqual([]);
    expect(
      applyProgress(prev, next, r.t, { ...r, bailedOut: true }).gain.badges,
    ).toEqual([]);
  });

  it("a daily best saved later re-checks counts only", () => {
    const prev = withResults(1);
    const next = addDaily(prev, "2026-12-20", pb, 1);
    const { store, gain } = applyProgress(prev, next, T);
    expect(store.progress?.tests).toBe(1);
    expect(gain.badges).toEqual(["daily-debut"]);
  });
});
