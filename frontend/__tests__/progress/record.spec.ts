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

describe("progress recording and privacy", () => {
  beforeEach(() => {
    gate.stats = true;
    gate.progress = true;
    gate.kids = false;
    localStorage.clear();
  });

  it("keep stats off: nothing stored, no note", async () => {
    const m = await boot();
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
    expect(m.lastProgressGain()).toBeNull();
  });

  it("on: counts tests and reports what each test earned", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    const m = await boot();
    m.recordStatsResult(ce(0, { mode: "words", mode2: "10" }), undefined);
    expect(stored()?.progress).toEqual({
      tests: 1,
      badges: { "first-paw": T },
    });
    expect(m.lastProgressGain()).toEqual({
      t: T,
      level: undefined,
      badges: ["first-paw"],
    });
    m.recordStatsResult(ce(1), undefined);
    expect(stored()?.progress?.tests).toBe(2);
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
    expect(Object.keys(stored()?.progress?.badges ?? {})).toEqual([
      "first-paw",
    ]);
    expect(stored()?.progress?.tests).toBe(3);
  });

  it("flag off: no progress written, saved progress kept as is", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    gate.progress = false;
    const m = await boot();
    m.recordStatsResult(ce(), undefined);
    expect(stored()?.results).toHaveLength(1);
    expect(stored()?.progress).toBeUndefined();
    expect(m.lastProgressGain()).toBeNull();
    const withProgress = {
      ...stored(),
      progress: { tests: 40, badges: { "first-paw": 1 } },
    };
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(withProgress));
    m.recordStatsResult(ce(1), undefined);
    expect(stored()?.results).toHaveLength(2);
    expect(stored()?.progress).toEqual(withProgress.progress);
  });

  it("existing stats: backfill saved on the next test, no flood", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    let old = emptyStats();
    for (let i = 0; i < 20; i++) {
      old = addResult(old, {
        t: T - 1000 + i,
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
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(old));
    const m = await boot();
    m.recordStatsResult(ce(), undefined);
    expect(stored()?.progress?.tests).toBe(21);
    expect(Object.keys(stored()?.progress?.badges ?? {}).sort()).toEqual(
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
    expect(stored()?.progress?.tests).toBe(1);
    expect(Object.keys(stored()?.progress?.badges ?? {}).sort()).toEqual(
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
    expect(m.lastProgressGain()).toBeNull();
    // starts over
    m.recordStatsResult(ce(1), undefined);
    expect(stored()?.progress?.tests).toBe(1);
  });

  it("turning keep stats on with nothing saved writes nothing", async () => {
    const m = await boot();
    m.setStatsOptIn(true);
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
  });
});
