import { describe, expect, it } from "vitest";

import {
  dailyCopy,
  formatLocalTime,
  nextDailyParts,
  nextDailyText,
} from "../../src/ts/daily/copy";

describe("daily copy", () => {
  it("is lowercase apart from the UTC acronym", () => {
    for (const value of Object.values(dailyCopy)) {
      const s = typeof value === "function" ? value(2 as never) : value;
      const text = s.replace(/UTC/g, "");
      expect(text, s).toBe(text.toLowerCase());
    }
  });

  it("session banner says keep stats turns on personal stats incl. history (Legal)", () => {
    expect(dailyCopy.session).toBe(
      "saved for this session only. turn on keep stats on this device to save your daily bests, streak and test history here.",
    );
  });

  it("counts attempts and days", () => {
    expect(dailyCopy.attempt(2)).toBe("attempt 2");
    expect(dailyCopy.attempts(1)).toBe("1 attempt");
    expect(dailyCopy.attempts(3)).toBe("3 attempts");
    expect(dailyCopy.days(1)).toBe("1 day");
  });

  it("gives the next daily as a countdown and a local time", () => {
    const now = Date.UTC(2026, 11, 29, 23, 48);
    const next = Date.UTC(2026, 11, 30);
    expect(nextDailyText(now, "en-US")).toBe(
      `next in 12m · ${formatLocalTime(next, "en-US")} your time`,
    );
    expect(nextDailyParts(now, "en-US")).toEqual({
      countdown: "next in 12m",
      time: `${formatLocalTime(next, "en-US")} your time`,
    });
    expect(formatLocalTime(next, "en-US")).toMatch(/^\d{1,2}:00\s?[AP]M$/);
  });
});
