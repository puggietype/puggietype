import { beforeEach, describe, expect, it, vi } from "vitest";

const gate = vi.hoisted(() => ({ kids: false }));

vi.mock("../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) =>
    flag === "personalStats" || flag === "dailyChallenge",
}));
vi.mock("../../src/ts/multiplayer/store", () => ({
  kidsFlow: () => gate.kids,
}));
vi.mock("../../src/ts/states/notifications", () => ({
  showErrorNotification: vi.fn(),
}));

import { STATS_OPT_IN_KEY } from "../../src/ts/stats/opt-in";
import { STATS_STORAGE_KEY } from "../../src/ts/stats/store";

type Mods = typeof import("../../src/ts/daily/session") &
  typeof import("../../src/ts/stats/opt-in") &
  typeof import("../../src/ts/stats/record") &
  typeof import("../../src/ts/stats/storage");

async function boot(): Promise<Mods> {
  vi.resetModules();
  return {
    ...(await import("../../src/ts/daily/session")),
    ...(await import("../../src/ts/stats/opt-in")),
    ...(await import("../../src/ts/stats/record")),
    ...(await import("../../src/ts/stats/storage")),
  };
}

const DAY = "2026-12-29";
const ce = (wpm: number, acc = 97, minute = 0) =>
  ({
    timestamp: Date.UTC(2026, 11, 29, 12, minute),
    mode: "quote",
    mode2: "1234",
    language: "english",
    punctuation: false,
    numbers: false,
    wpm,
    rawWpm: wpm + 2,
    acc,
    consistency: 80,
    testDuration: 30,
  }) as const;

function run(
  m: Mods,
  wpm: number,
  acc = 97,
  minute = 0,
): ReturnType<Mods["recordDailyRun"]> {
  const e = ce(wpm, acc, minute);
  return m.recordDailyRun(DAY, m.toPb(m.toStatsResult(e)), () =>
    m.recordStatsResult(e, undefined, DAY),
  );
}

type Stored = {
  results: { t: number; wpm: number }[];
  days: string[];
  daily?: Record<string, { wpm: number; attempts: number }>;
} | null;
const stored = (): Stored =>
  JSON.parse(localStorage.getItem(STATS_STORAGE_KEY) ?? "null") as Stored;

describe("daily session and privacy", () => {
  beforeEach(() => {
    gate.kids = false;
    localStorage.clear();
  });

  it("not opted in: nothing written, session keeps best and attempts", async () => {
    const m = await boot();
    const first = run(m, 80);
    expect(first).toMatchObject({
      attempt: 1,
      bestToday: true,
      newBest: false,
    });
    const second = run(m, 70, 97, 1);
    expect(second).toMatchObject({
      attempt: 2,
      bestToday: false,
      newBest: false,
    });
    const third = run(m, 90, 97, 2);
    expect(third).toMatchObject({ attempt: 3, bestToday: true, newBest: true });
    expect(localStorage.length).toBe(0);
    expect(m.getDailyStatus(DAY)).toMatchObject({
      attempts: 3,
      best: { wpm: 90 },
    });
    expect(m.lastDailyRun()?.t).toBe(ce(90, 97, 2).timestamp);
  });

  it("kids flow: nothing written even with a stored opt-in", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    gate.kids = true;
    const m = await boot();
    run(m, 80);
    m.keepDailyStats();
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
    expect(localStorage.length).toBe(1);
  });

  it("opted in: records the result and the daily best", async () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    const m = await boot();
    run(m, 80);
    run(m, 70, 97, 1);
    expect(stored()?.results).toHaveLength(2);
    expect(stored()?.daily?.[DAY]).toMatchObject({ wpm: 80, attempts: 2 });
    expect(m.getDailyStatus(DAY)).toMatchObject({ attempts: 2 });
    // reset my stats clears it
    m.resetStats();
    m.refreshDailyStore();
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
  });

  it("keep stats saves the session's full results and daily once", async () => {
    const m = await boot();
    run(m, 80);
    run(m, 85, 97, 1);
    expect(localStorage.length).toBe(0);
    m.keepDailyStats();
    expect(m.isStatsOptIn()).toBe(true);
    // full results, not only the daily best: /stats isn't "no tests yet"
    expect(stored()?.results.map((r) => r.wpm)).toEqual([80, 85]);
    expect(stored()?.days).toHaveLength(1);
    expect(stored()?.daily?.[DAY]).toMatchObject({ wpm: 85, attempts: 2 });
    expect(m.getDailyStatus(DAY)).toMatchObject({
      attempts: 2,
      best: { wpm: 85 },
    });
    // twice never double-records
    m.persistSessionDaily();
    m.keepDailyStats();
    expect(stored()?.results).toHaveLength(2);
    expect(stored()?.daily?.[DAY]?.attempts).toBe(2);
    // later runs go straight to storage
    run(m, 60, 97, 2);
    expect(stored()?.results).toHaveLength(3);
    expect(stored()?.daily?.[DAY]).toMatchObject({ wpm: 85, attempts: 3 });
  });

  it("a failed replay stays pending and is retried once", async () => {
    const m = await boot();
    const pb = m.toPb(m.toStatsResult(ce(80)));
    let ok = false;
    const record = vi.fn(() => ok);
    m.recordDailyRun(DAY, pb, record);
    expect(record).toHaveBeenCalledTimes(1);
    m.setStatsOptIn(true);
    await Promise.resolve();
    expect(record).toHaveBeenCalledTimes(2);
    // no daily-best fallback while the run still has its callback
    expect(stored()?.daily?.[DAY]).toBeUndefined();
    ok = true;
    m.persistSessionDaily();
    m.persistSessionDaily();
    expect(record).toHaveBeenCalledTimes(3);
  });

  it("reset clears pending callbacks", async () => {
    const m = await boot();
    const record = vi.fn(() => false);
    m.recordDailyRun(DAY, m.toPb(m.toStatsResult(ce(80))), record);
    m.__resetDailySession();
    m.setStatsOptIn(true);
    await Promise.resolve();
    m.persistSessionDaily();
    expect(record).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
  });

  it("turning keep stats on elsewhere also saves the session", async () => {
    const m = await boot();
    run(m, 80);
    m.setStatsOptIn(true);
    await Promise.resolve();
    expect(stored()?.results).toHaveLength(1);
    expect(stored()?.daily?.[DAY]).toMatchObject({ wpm: 80, attempts: 1 });
  });
});
