import { describe, expect, it } from "vitest";

import {
  ACCESSORY_IDS,
  getActiveAccessories,
  getActiveSeason,
  isSeasonActive,
  resolveAccessory,
  SEASONS,
  type SeasonDefinition,
} from "../../src/ts/accessories/seasons";

const day = (m: number, d: number, y = 2026): Date => new Date(y, m - 1, d, 12);
const winter = SEASONS[0] as SeasonDefinition;

describe("seasons", () => {
  it("winter wraps the new year: Dec 1 - Jan 31 inclusive", () => {
    expect(isSeasonActive(winter, day(11, 30))).toBe(false);
    expect(isSeasonActive(winter, day(12, 1))).toBe(true);
    expect(isSeasonActive(winter, day(12, 31))).toBe(true);
    expect(isSeasonActive(winter, day(1, 1, 2027))).toBe(true);
    expect(isSeasonActive(winter, day(1, 31, 2027))).toBe(true);
    expect(isSeasonActive(winter, day(2, 1, 2027))).toBe(false);
    expect(isSeasonActive(winter, day(7, 4))).toBe(false);
  });

  it("handles same-year ranges", () => {
    const spring: SeasonDefinition = {
      ...winter,
      startMonthDay: [3, 1],
      endMonthDay: [5, 31],
    };
    expect(isSeasonActive(spring, day(2, 28))).toBe(false);
    expect(isSeasonActive(spring, day(3, 1))).toBe(true);
    expect(isSeasonActive(spring, day(5, 31))).toBe(true);
    expect(isSeasonActive(spring, day(6, 1))).toBe(false);
  });

  it("active season and accessories follow the date", () => {
    expect(getActiveSeason(day(12, 25))?.id).toBe("winter-new-year");
    expect(getActiveSeason(day(6, 1))).toBeUndefined();
    expect(getActiveAccessories(day(6, 1))).toEqual([]);
    expect(getActiveAccessories(day(1, 15)).map((a) => a.id)).toEqual(
      ACCESSORY_IDS.filter((id) => id !== "none"),
    );
  });

  it("resolveAccessory: in-season ids pass, everything else is none", () => {
    expect(resolveAccessory("beanie", day(12, 1))).toBe("beanie");
    expect(resolveAccessory("snowflake-bow", day(1, 31))).toBe("snowflake-bow");
    expect(resolveAccessory("top-hat", day(12, 31))).toBe("top-hat");
    expect(resolveAccessory("beanie", day(2, 1))).toBe("none");
    expect(resolveAccessory("none", day(12, 1))).toBe("none");
    // retired neck items
    expect(resolveAccessory("scarf", day(12, 1))).toBe("none");
    expect(resolveAccessory("snowflake-collar", day(12, 1))).toBe("none");
    expect(resolveAccessory(null, day(12, 1))).toBe("none");
    expect(resolveAccessory(undefined, day(12, 1))).toBe("none");
  });
});
