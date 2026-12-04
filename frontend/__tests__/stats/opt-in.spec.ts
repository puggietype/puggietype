import { beforeEach, describe, expect, it, vi } from "vitest";

const gate = vi.hoisted(() => ({ flag: true, kids: false }));

vi.mock("../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) => flag === "personalStats" && gate.flag,
}));
vi.mock("../../src/ts/multiplayer/store", () => ({
  kidsFlow: () => gate.kids,
}));
vi.mock("../../src/ts/states/notifications", () => ({
  showErrorNotification: vi.fn(),
}));

import { STATS_OPT_IN_KEY } from "../../src/ts/stats/opt-in";
import { STATS_STORAGE_KEY } from "../../src/ts/stats/store";

type OptIn = typeof import("../../src/ts/stats/opt-in");
type Record = typeof import("../../src/ts/stats/record");
type Storage = typeof import("../../src/ts/stats/storage");

/** fresh modules, so the signal reads localStorage as it is now (a boot) */
async function boot(): Promise<OptIn & Record & Storage> {
  vi.resetModules();
  return {
    ...(await import("../../src/ts/stats/opt-in")),
    ...(await import("../../src/ts/stats/record")),
    ...(await import("../../src/ts/stats/storage")),
  };
}

const ce = {
  timestamp: new Date(2026, 11, 4, 12).getTime(),
  mode: "words",
  mode2: "10",
  language: "english",
  punctuation: false,
  numbers: false,
  wpm: 60,
  rawWpm: 62,
  acc: 96,
  consistency: 80,
  testDuration: 9,
} as const;

const results = (): number =>
  (
    JSON.parse(localStorage.getItem(STATS_STORAGE_KEY) ?? "null") as {
      results: unknown[];
    } | null
  )?.results.length ?? 0;

describe("keep stats on this device (opt-in)", () => {
  beforeEach(() => {
    gate.flag = true;
    gate.kids = false;
    localStorage.clear();
  });

  it("is off by default and reading it writes nothing", async () => {
    const m = await boot();
    expect(m.isStatsOptIn()).toBe(false);
    expect(m.readStatsOptIn()).toBe(false);
    expect(localStorage.getItem(STATS_OPT_IN_KEY)).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("reads a stored choice; invalid values read as off", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    expect((await boot()).isStatsOptIn()).toBe(true);
    for (const bad of ["1", '"true"', "{nope", "null"]) {
      localStorage.setItem(STATS_OPT_IN_KEY, bad);
      expect((await boot()).isStatsOptIn(), bad).toBe(false);
    }
  });

  it("off: finishing a test writes nothing at all", async () => {
    const m = await boot();
    m.recordStatsResult(ce, undefined);
    expect(localStorage.length).toBe(0);
  });

  it("the switch writes the choice and starts recording", async () => {
    const m = await boot();
    m.setStatsOptIn(true);
    expect(localStorage.getItem(STATS_OPT_IN_KEY)).toBe("true");
    expect(m.isStatsOptIn()).toBe(true);
    m.recordStatsResult(ce, undefined);
    expect(results()).toBe(1);
  });

  it("turning it off stops recording and keeps saved data", async () => {
    const m = await boot();
    m.setStatsOptIn(true);
    m.recordStatsResult(ce, undefined);
    m.setStatsOptIn(false);
    expect(localStorage.getItem(STATS_OPT_IN_KEY)).toBe("false");
    expect(m.isStatsOptIn()).toBe(false);
    m.recordStatsResult({ ...ce, timestamp: ce.timestamp + 1000 }, undefined);
    expect(results()).toBe(1);
    expect(m.loadStats().results).toHaveLength(1);
  });

  it("reset removes the stats and keeps the choice", async () => {
    const m = await boot();
    m.setStatsOptIn(true);
    m.recordStatsResult(ce, undefined);
    m.resetStats();
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(STATS_OPT_IN_KEY)).toBe("true");
    expect(m.isStatsOptIn()).toBe(true);
  });

  it("flag off or kids flow: the switch does nothing and nothing records", async () => {
    for (const g of [
      { flag: false, kids: false },
      { flag: true, kids: true },
    ]) {
      localStorage.clear();
      gate.flag = g.flag;
      gate.kids = g.kids;
      const m = await boot();
      m.setStatsOptIn(true);
      expect(localStorage.length).toBe(0);
      expect(m.isStatsOptIn()).toBe(false);
      // even with a choice saved earlier
      localStorage.setItem(STATS_OPT_IN_KEY, "true");
      m.recordStatsResult(ce, undefined);
      expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
    }
  });
});
