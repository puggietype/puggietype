import { beforeEach, describe, expect, it, vi } from "vitest";

const gate = vi.hoisted(() => ({ progress: true }));

vi.mock("../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) =>
    flag === "personalStats" ||
    (flag === "progressLevels" && gate.progress) ||
    flag === "dailyChallenge",
}));
vi.mock("../../src/ts/multiplayer/store", () => ({ kidsFlow: () => false }));
vi.mock("../../src/ts/states/notifications", () => ({
  showErrorNotification: vi.fn(),
}));

import { PROGRESS_STORAGE_KEY } from "../../src/ts/progress/saved";
import { STATS_OPT_IN_KEY } from "../../src/ts/stats/opt-in";
import {
  addResult,
  emptyStats,
  readStats,
  serializeStats,
  STATS_STORAGE_KEY,
} from "../../src/ts/stats/store";
import { parse645abf8 } from "./fixtures/store-645abf8";

type Mods = typeof import("../../src/ts/daily/session") &
  typeof import("../../src/ts/stats/record") &
  typeof import("../../src/ts/stats/storage");

async function boot(): Promise<Mods> {
  vi.resetModules();
  return {
    ...(await import("../../src/ts/daily/session")),
    ...(await import("../../src/ts/stats/record")),
    ...(await import("../../src/ts/stats/storage")),
  };
}

const T = Date.UTC(2026, 11, 29, 12);

type In = Parameters<Mods["recordStatsResult"]>[0];
const ce = (minute: number, over: Record<string, unknown> = {}): In =>
  ({
    timestamp: T + minute * 60_000,
    mode: "time" as const,
    mode2: "30",
    language: "english",
    punctuation: false,
    numbers: false,
    wpm: 70 + minute,
    rawWpm: 72,
    acc: 99,
    consistency: 80,
    testDuration: 30,
    funbox: [] as string[],
    bailedOut: false,
    ...over,
  }) as In;

const raw = (): string => localStorage.getItem(STATS_STORAGE_KEY) ?? "";

describe("puggie-stats stays readable by 645abf8", () => {
  beforeEach(() => {
    gate.progress = true;
    localStorage.clear();
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
  });

  it("tests, daily runs and progress: parses with the old schema, no loss", async () => {
    const m = await boot();
    for (let i = 0; i < 12; i++) m.recordStatsResult(ce(i), undefined);
    const quote = ce(20, { mode: "quote", mode2: "77", quoteLength: 1 });
    m.recordDailyRun("2026-12-29", m.toPb(m.toStatsResult(quote)), () =>
      m.recordStatsResult(quote, undefined, "2026-12-29"),
    );
    m.recordDailyRun("2026-12-29", m.toPb(m.toStatsResult(quote)), () =>
      m.recordStatsResult(
        ce(21, { mode: "quote", mode2: "77", quoteLength: 1 }),
        undefined,
        "2026-12-29",
      ),
    );
    // progress was written, in its own key
    expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).not.toBeNull();
    const old = parse645abf8(raw());
    expect(old.success).toBe(true);
    // what the old build reads is everything this build reads
    expect(old.data).toEqual(m.loadStats());
    expect(old.data?.results).toHaveLength(14);
    expect(Object.keys(old.data?.daily ?? {})).toEqual(["2026-12-29"]);
  });

  it("a legacy progress field (unreleased build) is dropped on the next write", async () => {
    const s = addResult(emptyStats(), (await boot()).toStatsResult(ce(0)));
    localStorage.setItem(
      STATS_STORAGE_KEY,
      JSON.stringify({ ...s, progress: { tests: 3, badges: {} } }),
    );
    const m = await boot();
    expect(m.loadStats()).toEqual(s);
    m.recordStatsResult(ce(1), undefined);
    expect(parse645abf8(raw()).success).toBe(true);
    expect(m.loadStats().results).toHaveLength(2);
  });
});

describe("puggie-stats tolerance", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
  });

  it("unknown top-level keys are ignored on read and kept on write", async () => {
    const s = addResult(emptyStats(), (await boot()).toStatsResult(ce(0)));
    localStorage.setItem(
      STATS_STORAGE_KEY,
      JSON.stringify({ ...s, future: { x: [1, 2] } }),
    );
    const m = await boot();
    expect(m.loadStats()).toEqual(s);
    m.recordStatsResult(ce(1), undefined);
    const after = JSON.parse(raw()) as Record<string, unknown>;
    expect(after["future"]).toEqual({ x: [1, 2] });
    expect(m.loadStats().results).toHaveLength(2);
    // known fields can't be shadowed by an unknown-key copy
    expect(JSON.parse(serializeStats(s, { results: [] }))).toEqual(s);
  });

  it("known fields stay strict", () => {
    const s = emptyStats();
    for (const bad of [
      { ...s, v: 2 },
      { ...s, results: "nope" },
      { ...s, pbs: { x: { wpm: -1 } } },
      { ...s, results: [{ t: 1, extra: true }] },
    ]) {
      expect(readStats(JSON.stringify(bad)).kind).toBe("unreadable");
    }
    expect(readStats("{").kind).toBe("unreadable");
    expect(readStats("[]").kind).toBe("unreadable");
    expect(readStats(null).kind).toBe("missing");
  });

  it("an unreadable store is never overwritten; reset clears it", async () => {
    const bad = JSON.stringify({ ...emptyStats(), v: 2, results: [1] });
    localStorage.setItem(STATS_STORAGE_KEY, bad);
    const m = await boot();
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(m.isStatsUnreadable()).toBe(true);
    expect(m.recordStatsResult(ce(0), undefined)).toBe(false);
    m.persistProgressBackfill();
    err.mockRestore();
    expect(raw()).toBe(bad);
    expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).toBeNull();
    m.resetStats();
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
    m.recordStatsResult(ce(1), undefined);
    expect(m.loadStats().results).toHaveLength(1);
  });
});
