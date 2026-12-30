import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  DAILY_MAX_CHARS,
  DAILY_MIN_CHARS,
  DAILY_REPEAT_WINDOW,
  DAILY_SEED_PREFIX,
  dailyCycle,
  dailyIndex,
  dailyPool,
  formatCountdown,
  formatUtcDayLabel,
  hashString,
  isDailyEligible,
  msUntilNextUtcDay,
  pickDailyQuote,
  previousUtcDay,
  repeatWindow,
  utcDay,
} from "../../src/ts/daily/picker";
import { DAILY_ALLOWLIST } from "../../src/ts/daily/allowlist";

type Q = { id: number; text: string; source: string; length: number };
const english = JSON.parse(
  readFileSync(
    path.join(__dirname, "../../static/quotes/english.json"),
    "utf-8",
  ),
) as { quotes: Q[] };

const q = (id: number, text: string, source = "Someone"): Q => ({
  id,
  text,
  source,
  length: text.length,
});
// reviewed pool (allowlist.ts, v3 review 2026-12-29)
const POOL_SIZE = 2425;
const PICK_20261229 = 493;
const PICK_20270601 = 3802;
const ok = "a calm sentence about typing practice ".repeat(5).trim();

describe("daily picker", () => {
  it("utcDay uses UTC, not local time", () => {
    expect(utcDay(Date.UTC(2026, 11, 29, 23, 59, 59))).toBe("2026-12-29");
    expect(utcDay(Date.UTC(2026, 11, 30, 0, 0, 0))).toBe("2026-12-30");
    expect(previousUtcDay("2027-01-01")).toBe("2026-12-31");
    expect(previousUtcDay("2028-03-01")).toBe("2028-02-29");
  });

  it("countdown and labels", () => {
    expect(msUntilNextUtcDay(Date.UTC(2026, 11, 29, 18, 48))).toBe(
      (5 * 60 + 12) * 60_000,
    );
    expect(formatCountdown((5 * 60 + 12) * 60_000)).toBe("5h 12m");
    expect(formatCountdown(12 * 60_000 + 59_000)).toBe("12m");
    expect(formatCountdown(10_000)).toBe("1m");
    expect(formatUtcDayLabel("2026-12-29")).toBe("Dec 29, 2026");
    expect(formatUtcDayLabel("2027-01-01")).toBe("Jan 1, 2027");
  });

  it("eligibility: length, text, source, control chars, blocked words", () => {
    expect(isDailyEligible(q(1, ok))).toBe(true);
    expect(isDailyEligible(q(1, "short"))).toBe(false);
    expect(isDailyEligible(q(1, "x ".repeat(200)))).toBe(false);
    expect(isDailyEligible(q(1, ok, ""))).toBe(false);
    expect(isDailyEligible({ id: 1, source: "a", length: 150 })).toBe(false);
    expect(isDailyEligible(q(1, `${ok}\u0007`))).toBe(false);
    expect(isDailyEligible(q(1, `${ok} damn`))).toBe(false);
    expect(isDailyEligible(q(1, `${ok} Suicide`))).toBe(false);
    // whole words only
    expect(isDailyEligible(q(1, `${ok} classic shell`))).toBe(true);
  });

  it("pool is sorted by id, allowlisted and deterministic per day", () => {
    const allow = new Set([1, 2, 3]);
    const pool = dailyPool([q(3, ok), q(1, ok), q(2, "nope"), q(4, ok)], allow);
    expect(pool.map((p) => p.id)).toEqual([1, 3]);
    // default allowlist: synthetic ids are not on it
    expect(dailyPool([q(-1, ok)])).toEqual([]);
    expect(DAILY_SEED_PREFIX).toBe("puggietype-daily-v2:");
    expect(hashString(`${DAILY_SEED_PREFIX}2026-12-29`)).toBe(
      hashString(`${DAILY_SEED_PREFIX}2026-12-29`),
    );
    expect(pickDailyQuote(pool, "2026-12-29")).toBe(
      pickDailyQuote(pool, "2026-12-29"),
    );
    expect(pickDailyQuote([] as Q[], "2026-12-29")).toBeUndefined();
  });

  it("allowlist is sorted, unique integers", () => {
    expect(DAILY_ALLOWLIST.length).toBe(POOL_SIZE);
    for (let i = 1; i < DAILY_ALLOWLIST.length; i++) {
      expect(DAILY_ALLOWLIST[i] as number).toBeGreaterThan(
        DAILY_ALLOWLIST[i - 1] as number,
      );
    }
    expect(DAILY_ALLOWLIST.every((id) => Number.isInteger(id))).toBe(true);
  });

  it("real english.json: reviewed pool, no lyrics or excluded quotes", () => {
    expect(english.quotes.length).toBeGreaterThan(1000);
    const pool = dailyPool(english.quotes);
    // pinned: changing the pool reshuffles the schedule, so it needs review
    expect(pool.length).toBe(POOL_SIZE);
    const ids = new Set(pool.map((p) => p.id));
    const allow = new Set(DAILY_ALLOWLIST);
    for (const p of pool) {
      expect(allow.has(p.id)).toBe(true);
      expect(p.length).toBeGreaterThanOrEqual(DAILY_MIN_CHARS);
      expect(p.length).toBeLessThanOrEqual(DAILY_MAX_CHARS);
      expect(p.source.trim()).not.toBe("");
    }
    // every allowlisted id is still in english.json and eligible
    expect(ids.size).toBe(DAILY_ALLOWLIST.length);
    // Legal 2026-12-29: confirmed lyrics, likely lyrics, self-loathing lines
    for (const id of [320, 6305, 4972, 1086, 669, 1378, 2062, 3662, 6539]) {
      expect(ids.has(id), `id ${id}`).toBe(false);
      expect(allow.has(id), `id ${id}`).toBe(false);
    }
  });

  it("real pool: no repeat within the window over 10 years, deterministic", () => {
    const pool = dailyPool(english.quotes);
    const w = repeatWindow(pool.length);
    expect(w).toBe(DAILY_REPEAT_WINDOW);
    const lastSeen = new Map<number, number>();
    let day = "2026-12-29";
    let minGap = Infinity;
    for (let i = 0; i < 3653; i++) {
      const id = pickDailyQuote(pool, day)?.id as number;
      expect(id).toBeDefined();
      const prev = lastSeen.get(id);
      if (prev !== undefined) minGap = Math.min(minGap, i - prev);
      lastSeen.set(id, i);
      day = utcDay(Date.parse(`${day}T00:00:00Z`) + 86_400_000);
    }
    expect(minGap).toBeGreaterThanOrEqual(DAILY_REPEAT_WINDOW);
    // the whole pool is used before 10 years are up
    expect(lastSeen.size).toBe(pool.length);
    // pinned picks: a schedule change must bump the seed
    expect(pickDailyQuote(pool, "2026-12-29")?.id).toBe(PICK_20261229);
    expect(pickDailyQuote(pool, "2027-06-01")?.id).toBe(PICK_20270601);
  });

  it("each cycle is a permutation and window holds for many pool sizes", () => {
    for (const size of [6, 7, 10, 50, 271, 1000]) {
      const w = repeatWindow(size);
      for (const cycle of [20_000, 20_001, 20_002]) {
        const order = dailyCycle(cycle, size);
        expect([...order].sort((a, b) => a - b)).toEqual(
          Array.from({ length: size }, (_, i) => i),
        );
      }
      // simulate 3 cycles of days across two boundaries
      const days = [20_000, 20_001, 20_002].flatMap((c) => [
        ...dailyCycle(c, size),
      ]);
      const last = new Map<number, number>();
      days.forEach((idx, i) => {
        const prev = last.get(idx);
        if (prev !== undefined) expect(i - prev).toBeGreaterThanOrEqual(w);
        last.set(idx, i);
      });
      expect(w).toBeGreaterThanOrEqual(2);
    }
  });

  it("dailyIndex stays in range for tiny pools", () => {
    for (const size of [1, 2, 3, 7]) {
      const i = dailyIndex("2026-12-29", size);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(size);
    }
  });
});
