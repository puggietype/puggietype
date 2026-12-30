import { describe, expect, it } from "vitest";

import {
  applyProgress,
  backfillTests,
  currentProgress,
  hasProgressData,
  LifetimeProgress,
} from "../../src/ts/progress/progress";
import {
  addDaily,
  addResult,
  emptyStats,
  MAX_RESULTS,
  StatsResult,
  StatsStore,
} from "../../src/ts/stats/store";
import {
  MAX_BADGES,
  readProgress,
  resultsSince,
  SavedProgress,
} from "../../src/ts/progress/saved";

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

const savedFor = (store: StatsStore, p: LifetimeProgress): SavedProgress => {
  const last = store.results[store.results.length - 1] as StatsResult;
  return { v: 1, ...p, last: { t: last.t, wpm: last.wpm } };
};

describe("saved progress record", () => {
  const ok: SavedProgress = {
    v: 1,
    tests: 5,
    badges: { "first-paw": T, "some-new-badge": T },
    last: { t: T, wpm: 50 },
  };

  it("round-trips and keeps unknown (future) badge ids", () => {
    expect(readProgress(JSON.stringify(ok))).toEqual({ kind: "ok", saved: ok });
    // a future field is dropped, not a parse failure
    expect(readProgress(JSON.stringify({ ...ok, xp: 3 }))).toEqual({
      kind: "ok",
      saved: ok,
    });
    expect(readProgress(null)).toEqual({ kind: "missing" });
  });

  it("bad data is corrupt; a newer version is left alone", () => {
    for (const bad of [
      "{",
      "null",
      "[]",
      JSON.stringify({ ...ok, tests: -1 }),
      JSON.stringify({ ...ok, badges: { X: 1 } }),
      JSON.stringify({ ...ok, last: undefined }),
      JSON.stringify({ ...ok, v: 0 }),
    ]) {
      expect(readProgress(bad).kind).toBe("corrupt");
    }
    const many = Object.fromEntries(
      Array.from({ length: MAX_BADGES + 1 }, (_, i) => [`b${i}`, T]),
    );
    expect(readProgress(JSON.stringify({ ...ok, badges: many })).kind).toBe(
      "corrupt",
    );
    expect(readProgress(JSON.stringify({ v: 2, anything: true }))).toEqual({
      kind: "newer",
    });
  });

  it("links by the newest result: results after it count on top", () => {
    const s = withResults(3);
    const saved = savedFor(s, { tests: 9, badges: {} });
    expect(resultsSince(saved, s)).toEqual([]);
    // an older build added two more tests
    const more = addResult(
      addResult(s, res({ t: T + 50 })),
      res({ t: T + 51 }),
    );
    expect(resultsSince(saved, more)?.map((r) => r.t)).toEqual([
      T + 50,
      T + 51,
    ]);
    // reset (or replaced) history: stale
    expect(resultsSince(saved, emptyStats())).toBeUndefined();
    expect(resultsSince(saved, withResults(2, { wpm: 70 }))).toBeUndefined();
  });
});

describe("progress", () => {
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
    const p = currentProgress(s, undefined, T + 3 * DAY_MS);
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
    // linked saved progress wins over history
    const saved = savedFor(s, { tests: 500, badges: {} });
    const linked = currentProgress(s, saved, T);
    expect(linked.tests).toBe(500);
    // count badges are re-checked against the saved count
    expect(Object.keys(linked.badges)).toContain("paw-parade");
    // stale saved progress is ignored: history again
    expect(currentProgress(s, { ...saved, last: { t: 1, wpm: 1 } }, T)).toEqual(
      currentProgress(s, undefined, T),
    );
  });

  it("tests an older build added are counted once, badges re-checked", () => {
    const s = withResults(2);
    const saved = savedFor(s, { tests: 40, badges: { "first-paw": T } });
    // an older build saved one fast, accurate time 60 test
    const old = res({
      t: T + 9,
      mode: "time",
      mode2: "60",
      acc: 100,
      wpm: 100,
    });
    const more = addResult(s, old);
    const p = currentProgress(more, saved, T + 10);
    expect(p.tests).toBe(41);
    expect(Object.keys(p.badges)).toEqual(
      expect.arrayContaining(["first-paw", "flawless", "flying-paws"]),
    );
    // the next write links to the newest result: no double count
    const r = res({ t: T + 20 });
    const out = applyProgress(more, saved, addResult(more, r), r.t, r);
    expect(out.saved?.tests).toBe(42);
    expect(out.saved?.last).toEqual({ t: r.t, wpm: r.wpm });
    // they came from history: not reported as gains
    expect(out.gain.badges).toEqual([]);
    const again = applyProgress(
      addResult(more, r),
      out.saved,
      addResult(more, r),
      T + 30,
    );
    expect(again.saved?.tests).toBe(42);
  });

  it("a new test: counts one, reports only what it earned", () => {
    const prev = withResults(1);
    const r = res({ t: T + 10, mode: "time", mode2: "30", acc: 100 });
    const { saved, gain } = applyProgress(
      prev,
      undefined,
      addResult(prev, r),
      r.t,
      r,
    );
    expect(saved?.tests).toBe(2);
    // first paw came from history (backfill): not reported
    expect(gain).toEqual({
      t: r.t,
      level: 2,
      badges: ["steady-paws", "flawless"],
    });
    expect(Object.keys(saved?.badges ?? {})).toContain("first-paw");
  });

  it("backfill never floods: big history, one more test, no badge note", () => {
    const prev = withResults(100, {
      mode: "time",
      mode2: "60",
      acc: 100,
      wpm: 100,
    });
    const r = res({ t: T + 1000 });
    const { saved, gain } = applyProgress(
      prev,
      undefined,
      addResult(prev, r),
      r.t,
      r,
    );
    expect(gain.badges).toEqual([]);
    expect(gain.level).toBeUndefined();
    expect(saved?.tests).toBe(101);
    expect(Object.keys(saved?.badges ?? {})).toEqual(
      expect.arrayContaining(["regular", "flawless", "flying-paws"]),
    );
  });

  it("a brand new player's first test earns first paw", () => {
    const prev = emptyStats();
    const r = res();
    const { gain } = applyProgress(prev, undefined, addResult(prev, r), r.t, r);
    expect(gain).toEqual({ t: r.t, level: undefined, badges: ["first-paw"] });
    // no results at all: nothing to save
    expect(applyProgress(prev, undefined, prev, T).saved).toBeUndefined();
  });

  it("badges and lifetime count outlive the history caps", () => {
    let s = withResults(MAX_RESULTS);
    let saved = applyProgress(s, undefined, s, T).saved;
    expect(saved?.tests).toBe(MAX_RESULTS);
    for (let i = 0; i < 5; i++) {
      const r = res({ t: T + 5000 + i });
      const next = addResult(s, r);
      saved = applyProgress(s, saved, next, r.t, r).saved;
      s = next;
    }
    expect(s.results).toHaveLength(MAX_RESULTS);
    expect(saved?.tests).toBe(MAX_RESULTS + 5);
    // older results rolled off: badges and count stay while linked
    const p = currentProgress({ ...s, days: [] }, saved, T);
    expect(p.tests).toBe(MAX_RESULTS + 5);
    expect(Object.keys(p.badges)).toContain("paw-parade");
  });

  it("speed badge needs the live result's funbox and bail info", () => {
    const prev = withResults(1);
    const r = res({ t: T + 1, mode: "time", mode2: "60", acc: 100, wpm: 100 });
    const next = addResult(prev, r);
    expect(
      applyProgress(prev, undefined, next, r.t, { ...r, funbox: ["mirror"] })
        .gain.badges,
    ).toEqual([]);
    expect(
      applyProgress(prev, undefined, next, r.t, { ...r, bailedOut: true }).gain
        .badges,
    ).toEqual([]);
  });

  it("a daily best saved later re-checks counts only", () => {
    const prev = withResults(1);
    const next = addDaily(prev, "2026-12-20", pb, 1);
    const { saved, gain } = applyProgress(prev, undefined, next, T);
    expect(saved?.tests).toBe(1);
    expect(gain.badges).toEqual(["daily-debut"]);
  });
});
