import { describe, expect, it } from "vitest";

import {
  BADGES,
  BadgeContext,
  earnedBadges,
  isQualifying,
  QualifyInput,
} from "../../src/ts/progress/badges";

const r = (over: Partial<QualifyInput> = {}): QualifyInput => ({
  mode: "time",
  mode2: "30",
  dur: 30,
  acc: 100,
  wpm: 120,
  ...over,
});

const ctx = (over: Partial<BadgeContext> = {}): BadgeContext => ({
  tests: 0,
  bestStreak: 0,
  dailyDays: 0,
  results: [],
  ...over,
});

describe("progress badges", () => {
  it("12 badges, unique lowercase ids and names, solid icons", () => {
    expect(BADGES).toHaveLength(12);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(12);
    for (const b of BADGES) {
      expect(b.id).toMatch(/^[a-z0-9-]{1,32}$/);
      expect(b.name).toBe(b.name.toLowerCase());
      expect(b.requirement).toBe(b.requirement.toLowerCase());
      expect(b.icon).toMatch(/^fa-/);
    }
  });

  it("qualifying minimums", () => {
    expect(isQualifying(r({ mode: "time", mode2: "15", dur: 15 }))).toBe(false);
    expect(isQualifying(r({ mode: "time", mode2: "30" }))).toBe(true);
    expect(isQualifying(r({ mode: "time", mode2: "60", dur: 60 }))).toBe(true);
    // endless time counts by how long it ran
    expect(isQualifying(r({ mode: "time", mode2: "0", dur: 29 }))).toBe(false);
    expect(isQualifying(r({ mode: "time", mode2: "0", dur: 31 }))).toBe(true);
    expect(isQualifying(r({ mode: "words", mode2: "10" }))).toBe(false);
    expect(isQualifying(r({ mode: "words", mode2: "24" }))).toBe(false);
    expect(isQualifying(r({ mode: "words", mode2: "25" }))).toBe(true);
    expect(isQualifying(r({ mode: "words", mode2: "0" }))).toBe(false);
    expect(isQualifying(r({ mode: "quote", mode2: "short" }))).toBe(false);
    expect(isQualifying(r({ mode: "quote", mode2: "any" }))).toBe(false);
    for (const g of ["medium", "long", "thicc"]) {
      expect(isQualifying(r({ mode: "quote", mode2: g }))).toBe(true);
    }
  });

  it("never custom, zen, a funbox or a bailed out run", () => {
    expect(isQualifying(r({ mode: "custom", mode2: "custom" }))).toBe(false);
    expect(isQualifying(r({ mode: "zen", mode2: "zen" }))).toBe(false);
    expect(isQualifying(r({ funbox: ["mirror"] }))).toBe(false);
    expect(isQualifying(r({ funbox: [] }))).toBe(true);
    expect(isQualifying(r({ bailedOut: true }))).toBe(false);
    expect(isQualifying(r({ bailedOut: false }))).toBe(true);
  });

  it("count badges", () => {
    expect(earnedBadges(ctx())).toEqual([]);
    expect(earnedBadges(ctx({ tests: 1 }))).toEqual(["first-paw"]);
    expect(earnedBadges(ctx({ tests: 14 }))).toEqual(["first-paw"]);
    expect(earnedBadges(ctx({ tests: 15 }))).toEqual([
      "first-paw",
      "warming-up",
    ]);
    expect(earnedBadges(ctx({ tests: 60 }))).toContain("regular");
    expect(earnedBadges(ctx({ tests: 199 }))).not.toContain("paw-parade");
    expect(earnedBadges(ctx({ tests: 200 }))).toContain("paw-parade");
  });

  it("streak and daily badges", () => {
    expect(earnedBadges(ctx({ bestStreak: 2 }))).toEqual([]);
    expect(earnedBadges(ctx({ bestStreak: 3 }))).toEqual(["three-in-a-row"]);
    expect(earnedBadges(ctx({ bestStreak: 7 }))).toEqual([
      "three-in-a-row",
      "week-of-walks",
    ]);
    expect(earnedBadges(ctx({ dailyDays: 1 }))).toEqual(["daily-debut"]);
    expect(earnedBadges(ctx({ dailyDays: 6 }))).toEqual(["daily-debut"]);
    expect(earnedBadges(ctx({ dailyDays: 7 }))).toEqual([
      "daily-debut",
      "daily-regular",
    ]);
  });

  it("accuracy and speed badges on a qualifying test only", () => {
    const of = (q: Partial<QualifyInput>): string[] =>
      earnedBadges(ctx({ results: [r(q)] }));
    expect(of({ acc: 97.9, wpm: 50 })).toEqual([]);
    expect(of({ acc: 98, wpm: 50 })).toEqual(["steady-paws"]);
    expect(of({ acc: 100, wpm: 50 })).toEqual(["steady-paws", "flawless"]);
    expect(of({ acc: 95, wpm: 60 })).toEqual(["speedy-paws"]);
    expect(of({ acc: 94.9, wpm: 95 })).toEqual([]);
    expect(of({ acc: 95, wpm: 90 })).toEqual(["speedy-paws", "flying-paws"]);
    expect(of({ acc: 100, wpm: 120, mode: "words", mode2: "10" })).toEqual([]);
    expect(of({ acc: 100, wpm: 120, mode: "zen", mode2: "zen" })).toEqual([]);
    expect(of({ acc: 100, wpm: 120, mode: "custom", mode2: "custom" })).toEqual(
      [],
    );
    expect(of({ acc: 100, wpm: 120, funbox: ["nospace"] })).toEqual([]);
    expect(of({ acc: 100, wpm: 120, mode: "quote", mode2: "long" })).toEqual([
      "steady-paws",
      "flawless",
      "speedy-paws",
      "flying-paws",
    ]);
  });
});
