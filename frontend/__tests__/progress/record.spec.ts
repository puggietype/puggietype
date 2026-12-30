import { beforeEach, describe, expect, it, vi } from "vitest";

const gate = vi.hoisted(() => ({
  stats: true,
  progress: true,
  kids: false,
}));

vi.mock("../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) =>
    (flag === "personalStats" && gate.stats) ||
    (flag === "progressLevels" && gate.progress) ||
    flag === "dailyChallenge",
}));
vi.mock("../../src/ts/multiplayer/store", () => ({
  kidsFlow: () => gate.kids,
}));
vi.mock("../../src/ts/states/notifications", () => ({
  showErrorNotification: vi.fn(),
}));

import {
  PROGRESS_STORAGE_KEY,
  SavedProgress,
} from "../../src/ts/progress/saved";
import { STATS_OPT_IN_KEY } from "../../src/ts/stats/opt-in";
import {
  addResult,
  emptyStats,
  STATS_STORAGE_KEY,
  StatsStore,
} from "../../src/ts/stats/store";

type Mods = typeof import("../../src/ts/daily/session") &
  typeof import("../../src/ts/stats/opt-in") &
  typeof import("../../src/ts/stats/record") &
  typeof import("../../src/ts/stats/storage") &
  typeof import("../../src/ts/progress/state");

async function boot(): Promise<Mods> {
  vi.resetModules();
  return {
    ...(await import("../../src/ts/daily/session")),
    ...(await import("../../src/ts/stats/opt-in")),
    ...(await import("../../src/ts/stats/record")),
    ...(await import("../../src/ts/stats/storage")),
    ...(await import("../../src/ts/progress/state")),
  };
}

const T = Date.UTC(2026, 11, 29, 12);
const DAY = "2026-12-29";

type In = Parameters<
  typeof import("../../src/ts/stats/record").recordStatsResult
>[0];

const ce = (minute = 0, over: Record<string, unknown> = {}): In =>
  ({
    timestamp: T + minute * 60_000,
    mode: "time" as const,
    mode2: "30",
    language: "english",
    punctuation: false,
    numbers: false,
    wpm: 70,
    rawWpm: 72,
    acc: 100,
    consistency: 80,
    testDuration: 30,
    funbox: [] as string[],
    bailedOut: false,
    ...over,
  }) as In;

const stored = (): StatsStore | null =>
  JSON.parse(localStorage.getItem(STATS_STORAGE_KEY) ?? "null") as StatsStore;

const progress = (): SavedProgress | null =>
  JSON.parse(
    localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "null",
  ) as SavedProgress | null;

const old = (n: number, t0 = T - 1000): StatsStore => {
  let s = emptyStats();
  for (let i = 0; i < n; i++) {
    s = addResult(s, {
      t: t0 + i,
      mode: "time",
      mode2: "60",
      lang: "english",
      punc: false,
      num: false,
      wpm: 95,
      raw: 96,
      acc: 100,
      con: 80,
      dur: 60,
    });
  }
  return s;
};

describe("progress recording and privacy", () => {
  beforeEach(() => {
    gate.stats = true;
    gate.progress = true;
    gate.kids = false;
    localStorage.clear();
  });

  it("keep stats off: nothing stored, no note", async () => {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(old(3)));
    localStorage.setItem(STATS_OPT_IN_KEY, "false");
    let m = await boot();
    expect(m.recordStatsResult(ce(), undefined)).toBe(false);
    expect(progress()).toBeNull();
    localStorage.clear();
    m = await boot();
    expect(m.recordStatsResult(ce(), undefined)).toBe(false);
    expect(localStorage.length).toBe(0);
    expect(m.lastProgressGain()).toBeNull();
  });

  it("kids flow: nothing stored even with keep stats on", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    gate.kids = true;
    const m = await boot();
    expect(m.progressEnabled()).toBe(false);
    m.recordStatsResult(ce(), undefined);
    m.setStatsOptIn(true);
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).toBeNull();
    expect(m.lastProgressGain()).toBeNull();
  });

  it("on: counts tests and reports what each test earned", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    const m = await boot();
    m.recordStatsResult(ce(0, { mode: "words", mode2: "10" }), undefined);
    expect(progress()).toEqual({
      v: 1,
      tests: 1,
      badges: { "first-paw": T },
      last: { t: T, wpm: 70 },
    });
    // puggie-stats stays in the shape older builds read
    expect(Object.keys(stored() ?? {})).not.toContain("progress");
    expect(m.lastProgressGain()).toEqual({
      t: T,
      level: undefined,
      badges: ["first-paw"],
    });
    m.recordStatsResult(ce(1), undefined);
    expect(progress()?.tests).toBe(2);
    expect(m.lastProgressGain()).toEqual({
      t: T + 60_000,
      level: 2,
      badges: ["steady-paws", "flawless", "speedy-paws"],
    });
    // nothing new: the note keeps the last gain (a different result's t)
    m.recordStatsResult(ce(2), undefined);
    expect(m.lastProgressGain()?.t).toBe(T + 60_000);
  });

  it("funbox and bailed out runs don't earn speed or accuracy badges", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    const m = await boot();
    m.recordStatsResult(ce(0, { funbox: ["mirror"] }), undefined);
    m.recordStatsResult(ce(1, { bailedOut: true }), undefined);
    m.recordStatsResult(ce(2, { mode: "zen", mode2: "zen" }), undefined);
    expect(Object.keys(progress()?.badges ?? {})).toEqual(["first-paw"]);
    expect(progress()?.tests).toBe(3);
  });

  it("flag off: no progress written, saved progress kept as is", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    gate.progress = false;
    let m = await boot();
    m.recordStatsResult(ce(), undefined);
    expect(stored()?.results).toHaveLength(1);
    expect(progress()).toBeNull();
    expect(m.lastProgressGain()).toBeNull();
    const saved: SavedProgress = {
      v: 1,
      tests: 40,
      badges: { "first-paw": 1 },
      last: { t: T, wpm: 70 },
    };
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(saved));
    m.recordStatsResult(ce(1), undefined);
    expect(stored()?.results).toHaveLength(2);
    expect(progress()).toEqual(saved);
    // back on: the test saved while off counts on top, once
    gate.progress = true;
    m = await boot();
    m.recordStatsResult(ce(2), undefined);
    expect(progress()?.tests).toBe(42);
    expect(progress()?.last.t).toBe(T + 120_000);
  });

  it("tests an older build saved count once; its reset makes progress stale", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    const m = await boot();
    m.recordStatsResult(ce(), undefined);
    m.recordStatsResult(ce(1), undefined);
    expect(progress()?.tests).toBe(2);
    // an older build appends two tests to puggie-stats only
    let s = stored() as StatsStore;
    for (const minute of [2, 3]) {
      s = addResult(s, m.toStatsResult(ce(minute, { wpm: 40, acc: 90 })));
    }
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(s));
    expect(m.loadProgress(m.loadStats(), T).tests).toBe(4);
    m.recordStatsResult(ce(4), undefined);
    expect(progress()?.tests).toBe(5);
    // an older build resets and records one test: progress is stale
    localStorage.setItem(
      STATS_STORAGE_KEY,
      JSON.stringify(addResult(emptyStats(), m.toStatsResult(ce(9)))),
    );
    expect(m.loadProgress(m.loadStats(), T).tests).toBe(1);
    // ignored on read, replaced on the next test
    expect(progress()?.tests).toBe(5);
    m.recordStatsResult(ce(10), undefined);
    expect(progress()?.tests).toBe(2);
  });

  it("puggie-stats missing: saved progress is ignored, then replaced", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    const m = await boot();
    m.recordStatsResult(ce(), undefined);
    localStorage.removeItem(STATS_STORAGE_KEY);
    expect(m.loadProgress(m.loadStats(), T).tests).toBe(0);
    expect(progress()?.tests).toBe(1);
    // same result again in a fresh history: no reattach
    localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({ v: 1, tests: 50, badges: {}, last: { t: T, wpm: 70 } }),
    );
    localStorage.removeItem(STATS_STORAGE_KEY);
    m.recordStatsResult(ce(), undefined);
    expect(progress()?.tests).toBe(1);
  });

  it("corrupt progress is replaced; a newer build's is left alone", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    localStorage.setItem(PROGRESS_STORAGE_KEY, "{oops");
    const m = await boot();
    m.recordStatsResult(ce(), undefined);
    expect(progress()?.tests).toBe(1);
    const newer = JSON.stringify({ v: 2, level: 99 });
    localStorage.setItem(PROGRESS_STORAGE_KEY, newer);
    m.recordStatsResult(ce(1), undefined);
    expect(stored()?.results).toHaveLength(2);
    expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).toBe(newer);
  });

  it("progress can't be saved (storage full): stats still save", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    const m = await boot();
    m.recordStatsResult(ce(), undefined);
    const ls = window.localStorage;
    const setItem = ls.setItem.bind(ls);
    const spy = vi
      .spyOn(ls, "setItem")
      .mockImplementation((k: string, v: string) => {
        if (k === PROGRESS_STORAGE_KEY) throw new Error("quota exceeded");
        setItem(k, v);
      });
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(m.recordStatsResult(ce(1), undefined)).toBe(true);
    spy.mockRestore();
    err.mockRestore();
    expect(stored()?.results).toHaveLength(2);
    expect(progress()?.tests).toBe(1);
    // the old record still links: the missed test counts next time
    m.recordStatsResult(ce(2), undefined);
    expect(progress()?.tests).toBe(3);
  });

  it("viewing progress never writes it", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(old(5)));
    const m = await boot();
    expect(m.loadProgress(m.loadStats(), T).tests).toBe(5);
    expect(progress()).toBeNull();
  });

  it("viewing stale or corrupt progress leaves localStorage byte-identical", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(old(5)));
    const snapshot = (): Record<string, string | null> =>
      Object.fromEntries(
        Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]),
      );
    const m = await boot();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const removeItem = vi.spyOn(Storage.prototype, "removeItem");
    const stale = JSON.stringify({
      v: 1,
      tests: 50,
      badges: { "first-paw": T },
      last: { t: 1, wpm: 1 },
    });
    for (const raw of [stale, "{oops"]) {
      localStorage.setItem(PROGRESS_STORAGE_KEY, raw);
      setItem.mockClear();
      const before = snapshot();
      expect(m.loadProgress(m.loadStats(), T).tests).toBe(5);
      expect(snapshot()).toEqual(before);
      expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).toBe(raw);
      expect(setItem).not.toHaveBeenCalled();
      expect(removeItem).not.toHaveBeenCalled();
    }
    // stats missing too
    localStorage.removeItem(STATS_STORAGE_KEY);
    localStorage.setItem(PROGRESS_STORAGE_KEY, stale);
    setItem.mockClear();
    removeItem.mockClear();
    const before = snapshot();
    expect(m.loadProgress(m.loadStats(), T).tests).toBe(0);
    expect(snapshot()).toEqual(before);
    expect(setItem).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
    setItem.mockRestore();
    removeItem.mockRestore();
  });

  it("turning keep stats on saves the backfill once", async () => {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(old(5)));
    const m = await boot();
    m.setStatsOptIn(true);
    expect(progress()?.tests).toBe(5);
    expect(m.lastProgressGain()).toBeNull();
  });

  it("existing stats: backfill saved on the next test, no flood", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(old(20)));
    const m = await boot();
    m.recordStatsResult(ce(), undefined);
    expect(progress()?.tests).toBe(21);
    expect(Object.keys(progress()?.badges ?? {}).sort()).toEqual(
      [
        "first-paw",
        "warming-up",
        "steady-paws",
        "flawless",
        "speedy-paws",
        "flying-paws",
      ].sort(),
    );
    // 20 -> 21 tests stays level 6: nothing to report
    expect(m.lastProgressGain()).toBeNull();
  });

  it("a daily run played while off counts once keep stats is on", async () => {
    const m = await boot();
    const e = ce(0, { mode: "quote", mode2: "1234", quoteLength: 1 });
    m.recordDailyRun(DAY, m.toPb(m.toStatsResult(e)), () =>
      m.recordStatsResult(e, undefined, DAY),
    );
    expect(localStorage.length).toBe(0);
    m.keepDailyStats();
    expect(progress()?.tests).toBe(1);
    expect(Object.keys(progress()?.badges ?? {}).sort()).toEqual(
      [
        "daily-debut",
        "first-paw",
        "flawless",
        "speedy-paws",
        "steady-paws",
      ].sort(),
    );
    expect(m.lastProgressGain()?.t).toBe(T);
  });

  it("reset removes progress with the rest and clears the note", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    const m = await boot();
    m.recordStatsResult(ce(), undefined);
    expect(m.lastProgressGain()).not.toBeNull();
    m.resetStats();
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
    expect(progress()).toBeNull();
    expect(m.lastProgressGain()).toBeNull();
    // starts over
    m.recordStatsResult(ce(1), undefined);
    expect(progress()?.tests).toBe(1);
  });

  it("turning keep stats on with nothing saved writes nothing", async () => {
    const m = await boot();
    m.setStatsOptIn(true);
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
  });
});
