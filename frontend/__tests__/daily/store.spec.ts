import { describe, expect, it } from "vitest";

import {
  addDaily,
  addResult,
  emptyStats,
  MAX_DAILY,
  parseStats,
  StatsPb,
  StatsStoreSchema,
} from "../../src/ts/stats/store";

const pb = (wpm: number, acc = 97, t = 1): StatsPb => ({
  wpm,
  raw: wpm + 2,
  acc,
  con: 80,
  t,
});

describe("puggie-stats daily record", () => {
  it("is optional: old stores parse and stay version 1", () => {
    const s = emptyStats();
    expect(s.daily).toBeUndefined();
    expect(s.v).toBe(1);
    expect(StatsStoreSchema.safeParse(s).success).toBe(true);
  });

  it("counts attempts and keeps the best (beatsPb)", () => {
    let s = addDaily(emptyStats(), "2026-12-29", pb(80));
    s = addDaily(s, "2026-12-29", pb(70, 99, 2));
    expect(s.daily?.["2026-12-29"]).toEqual({ ...pb(80), attempts: 2 });
    s = addDaily(s, "2026-12-29", pb(90, 95, 3));
    expect(s.daily?.["2026-12-29"]).toEqual({ ...pb(90, 95, 3), attempts: 3 });
    expect(StatsStoreSchema.safeParse(s).success).toBe(true);
  });

  it("adds several attempts at once, ignores bad input", () => {
    const s = addDaily(emptyStats(), "2026-12-29", pb(80), 4);
    expect(s.daily?.["2026-12-29"]?.attempts).toBe(4);
    expect(addDaily(s, "29 Dec", pb(99))).toBe(s);
    expect(addDaily(s, "2026-12-29", pb(99), 0)).toBe(s);
  });

  it("keeps the newest 400 days", () => {
    let s = emptyStats();
    const start = Date.UTC(2025, 0, 1);
    for (let i = 0; i < MAX_DAILY + 5; i++) {
      const day = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
      s = addDaily(s, day, pb(60));
    }
    const days = Object.keys(s.daily ?? {});
    expect(days).toHaveLength(MAX_DAILY);
    expect(days[0]).toBe("2025-01-06");
    expect(StatsStoreSchema.safeParse(s).success).toBe(true);
  });

  it("schema: strict entries, positive int attempts, at most 400", () => {
    const base = emptyStats();
    const bad = [
      { "2026-12-29": { ...pb(80), attempts: 0 } },
      { "2026-12-29": { ...pb(80), attempts: 1.5 } },
      { "2026-12-29": { ...pb(80), attempts: 1, extra: 1 } },
      { "29-12-2026": { ...pb(80), attempts: 1 } },
    ];
    for (const daily of bad) {
      expect(StatsStoreSchema.safeParse({ ...base, daily }).success).toBe(
        false,
      );
    }
    const many: Record<string, unknown> = {};
    const start = Date.UTC(2025, 0, 1);
    for (let i = 0; i <= MAX_DAILY; i++) {
      const day = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
      many[day] = { ...pb(80), attempts: 1 };
    }
    const r = StatsStoreSchema.safeParse({ ...base, daily: many });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain("too many daily entries");
    expect(
      StatsStoreSchema.safeParse({
        ...base,
        daily: { "2026-12-29": { ...pb(80), con: null, attempts: 1 } },
      }).success,
    ).toBe(true);
  });

  it("addResult keeps the daily record", () => {
    const s = addDaily(emptyStats(), "2026-12-29", pb(80));
    const next = addResult(s, {
      t: Date.UTC(2026, 11, 29, 12),
      mode: "quote",
      mode2: "100",
      lang: "english",
      punc: false,
      num: false,
      wpm: 70,
      raw: 72,
      acc: 95,
      con: 70,
      dur: 30,
    });
    expect(next.daily).toEqual(s.daily);
    expect(parseStats(JSON.stringify(next)).daily).toEqual(s.daily);
  });
});
