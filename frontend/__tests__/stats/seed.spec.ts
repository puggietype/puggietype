import { describe, expect, it } from "vitest";

import { buildSeedStats } from "../../src/ts/dev/stats-seed";
import { streaks, weakKeys } from "../../src/ts/stats/derive";
import { StatsStoreSchema } from "../../src/ts/stats/store";

describe("dev stats seed", () => {
  it("is a valid store with history, a streak, bests and weak keys", () => {
    const now = new Date(2026, 11, 4, 21).getTime();
    const store = buildSeedStats(now);
    expect(StatsStoreSchema.safeParse(store).success).toBe(true);
    expect(store.results).toHaveLength(120);
    expect(store.results.every((r) => r.t <= now)).toBe(true);
    expect(streaks(store.days, now).current).toBeGreaterThanOrEqual(7);
    expect(store.days.length).toBeGreaterThan(25);
    expect(Object.keys(store.pbs).length).toBeGreaterThan(5);
    expect(weakKeys(store.keys)[0]?.char).toBe("q");
    expect(buildSeedStats(now)).toEqual(store);
  });
});
