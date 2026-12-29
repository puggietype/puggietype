import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  DAILY_MAX_CHARS,
  DAILY_MIN_CHARS,
  DAILY_SEED_PREFIX,
  dailyIndex,
  dailyPool,
  formatCountdown,
  formatUtcDayLabel,
  hashString,
  isDailyEligible,
  msUntilNextUtcDay,
  pickDailyQuote,
  previousUtcDay,
  utcDay,
} from "../../src/ts/daily/picker";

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

  it("pool is sorted by id and deterministic per day", () => {
    const pool = dailyPool([q(3, ok), q(1, ok), q(2, "nope")]);
    expect(pool.map((p) => p.id)).toEqual([1, 3]);
    expect(hashString(`${DAILY_SEED_PREFIX}2026-12-29`)).toBe(
      hashString(`${DAILY_SEED_PREFIX}2026-12-29`),
    );
    expect(pickDailyQuote(pool, "2026-12-29")).toBe(
      pickDailyQuote(pool, "2026-12-29"),
    );
    expect(pickDailyQuote([] as Q[], "2026-12-29")).toBeUndefined();
  });

  it("real english.json: a sane pool, never yesterday's quote", () => {
    expect(english.quotes.length).toBeGreaterThan(1000);
    const pool = dailyPool(english.quotes);
    expect(pool.length).toBeGreaterThan(500);
    for (const p of pool) {
      expect(p.length).toBeGreaterThanOrEqual(DAILY_MIN_CHARS);
      expect(p.length).toBeLessThanOrEqual(DAILY_MAX_CHARS);
      expect(p.source.trim()).not.toBe("");
    }
    // 2 years of days from today
    let day = "2026-12-29";
    let prevId = pickDailyQuote(pool, previousUtcDay(day))?.id;
    const seen = new Set<number>();
    for (let i = 0; i < 730; i++) {
      const id = pickDailyQuote(pool, day)?.id;
      expect(id).toBeDefined();
      expect(id).not.toBe(prevId);
      seen.add(id as number);
      prevId = id;
      day = utcDay(Date.parse(`${day}T00:00:00Z`) + 86_400_000);
    }
    // spread across the pool, not stuck on a few quotes
    expect(seen.size).toBeGreaterThan(400);
  });

  it("dailyIndex stays in range for tiny pools", () => {
    for (const size of [1, 2, 3, 7]) {
      const i = dailyIndex("2026-12-29", size);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(size);
    }
  });
});
