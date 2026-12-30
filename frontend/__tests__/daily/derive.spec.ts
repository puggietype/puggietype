import { describe, expect, it } from "vitest";

import { dailyStreak, formatDailyBest } from "../../src/ts/daily/derive";

describe("daily derive", () => {
  it("streak counts consecutive UTC days ending today or yesterday", () => {
    const days = ["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-24"];
    expect(dailyStreak(days, "2026-12-29")).toBe(3);
    expect(dailyStreak([...days, "2026-12-29"], "2026-12-29")).toBe(4);
    expect(dailyStreak(days, "2026-12-30")).toBe(0);
    expect(dailyStreak([], "2026-12-29")).toBe(0);
    expect(dailyStreak(["2026-12-31", "2027-01-01"], "2027-01-01")).toBe(2);
  });

  it("formats a best", () => {
    expect(formatDailyBest({ wpm: 84.4, acc: 98.7 })).toBe("84 wpm · 98%");
  });
});
