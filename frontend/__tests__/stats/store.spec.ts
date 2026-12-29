import { describe, expect, it } from "vitest";
import {
  addResult,
  beatsPb,
  capBytes,
  emptyStats,
  localDay,
  MAX_DAYS,
  MAX_KEYS,
  MAX_PBS,
  MAX_RESULTS,
  mergeKeys,
  parseStats,
  pbKey,
  StatsResult,
  statsBytes,
  statsMode2,
  StatsStoreSchema,
} from "../../src/ts/stats/store";

const DAY = 86_400_000;
const T0 = new Date(2026, 10, 1, 12).getTime();

function result(over: Partial<StatsResult> = {}): StatsResult {
  return {
    t: T0,
    mode: "time",
    mode2: "30",
    lang: "english",
    punc: false,
    num: false,
    wpm: 80,
    raw: 85,
    acc: 96,
    con: 75,
    dur: 30,
    ...over,
  };
}

describe("stats store", () => {
  it("adds a result, its pb, its local day and key totals", () => {
    const s = addResult(emptyStats(), result(), { a: [10, 2] });
    expect(s.results).toHaveLength(1);
    expect(s.pbs["time|30|english|false|false"]).toEqual({
      wpm: 80,
      raw: 85,
      acc: 96,
      con: 75,
      t: T0,
    });
    expect(s.days).toEqual([localDay(T0)]);
    expect(s.keys).toEqual({ a: [10, 2] });
    expect(StatsStoreSchema.safeParse(s).success).toBe(true);
  });

  it("pb: higher wpm wins, ties go to accuracy, slower runs keep the pb", () => {
    let s = addResult(emptyStats(), result({ wpm: 80, acc: 95 }));
    s = addResult(s, result({ wpm: 70, acc: 100, t: T0 + 1 }));
    expect(s.pbs[pbKey(result())]?.wpm).toBe(80);
    s = addResult(s, result({ wpm: 80, acc: 97, t: T0 + 2 }));
    expect(s.pbs[pbKey(result())]).toMatchObject({ acc: 97, t: T0 + 2 });
    s = addResult(s, result({ wpm: 90, acc: 90, t: T0 + 3 }));
    expect(s.pbs[pbKey(result())]).toMatchObject({ wpm: 90, t: T0 + 3 });
  });

  it("pb: a full wpm and accuracy tie never replaces the existing best (M05)", () => {
    let s = addResult(emptyStats(), result({ wpm: 80, acc: 95, t: T0 }));
    s = addResult(s, result({ wpm: 80, acc: 95, t: T0 + 1 }));
    expect(s.pbs[pbKey(result())]).toMatchObject({ wpm: 80, acc: 95, t: T0 });
    expect(
      beatsPb(
        { wpm: 80, raw: 85, acc: 95, con: 80, t: T0 + 1 },
        s.pbs[pbKey(result())],
      ),
    ).toBe(false);
  });

  it("pb key separates mode2, language, punctuation and numbers", () => {
    let s = emptyStats();
    s = addResult(s, result());
    s = addResult(s, result({ punc: true }));
    s = addResult(s, result({ num: true }));
    s = addResult(s, result({ lang: "spanish" }));
    s = addResult(s, result({ mode2: "60" }));
    expect(Object.keys(s.pbs)).toHaveLength(5);
  });

  it("caps results at 1000 (oldest dropped); pbs and days survive", () => {
    let s = addResult(emptyStats(), result({ wpm: 200, t: T0 - 500 * DAY }));
    for (let i = 0; i < MAX_RESULTS + 5; i++) {
      s = addResult(s, result({ wpm: 50, t: T0 + i }));
    }
    expect(s.results).toHaveLength(MAX_RESULTS);
    expect(s.results[0]?.t).toBe(T0 + 5);
    expect(s.results.at(-1)?.t).toBe(T0 + MAX_RESULTS + 4);
    expect(s.pbs[pbKey(result())]?.wpm).toBe(200);
    expect(s.days).toContain(localDay(T0 - 500 * DAY));
  });

  it("caps days at 400, keeping the newest", () => {
    let s = emptyStats();
    for (let i = 0; i < MAX_DAYS + 10; i++) {
      s = addResult(s, result({ t: T0 + i * DAY }));
    }
    expect(s.days).toHaveLength(MAX_DAYS);
    expect(s.days.at(-1)).toBe(localDay(T0 + (MAX_DAYS + 9) * DAY));
    expect(s.days).not.toContain(localDay(T0));
  });

  it("caps pbs at 200, keeping the most recent", () => {
    let s = emptyStats();
    for (let i = 0; i < MAX_PBS + 3; i++) {
      s = addResult(s, result({ mode2: String(i + 1), t: T0 + i }));
    }
    expect(Object.keys(s.pbs)).toHaveLength(MAX_PBS);
    expect(s.pbs["time|1|english|false|false"]).toBeUndefined();
    expect(s.pbs[`time|${MAX_PBS + 3}|english|false|false`]).toBeDefined();
  });

  it("caps keys at 96 distinct characters", () => {
    const many = Object.fromEntries(
      Array.from({ length: 120 }, (_, i) => [
        String.fromCharCode(0x100 + i),
        [1, 0] as [number, number],
      ]),
    );
    const keys = mergeKeys({ a: [1, 1] }, many);
    expect(Object.keys(keys)).toHaveLength(MAX_KEYS);
    expect(mergeKeys(keys, { a: [2, 0] })["a"]).toEqual([3, 1]);
  });

  it("caps total size by dropping the oldest results", () => {
    let s = emptyStats();
    for (let i = 0; i < 50; i++) s = addResult(s, result({ t: T0 + i }));
    const capped = capBytes(s, 2000);
    expect(statsBytes(capped)).toBeLessThanOrEqual(2000);
    expect(capped.results.length).toBeGreaterThan(0);
    expect(capped.results.at(-1)?.t).toBe(T0 + 49);
    expect(capped.pbs).toEqual(s.pbs);
  });

  it("1000 long-language results stay under 256 KB", () => {
    let s = emptyStats();
    for (let i = 0; i < MAX_RESULTS; i++) {
      s = addResult(
        s,
        result({ t: T0 + i * 1000, lang: "english_commonly_misspelled_x" }),
      );
    }
    expect(statsBytes(s)).toBeLessThanOrEqual(256 * 1024);
  });

  it("corrupt, unknown or wrong-version data reads as empty", () => {
    expect(parseStats(null)).toEqual(emptyStats());
    expect(parseStats("{nope")).toEqual(emptyStats());
    expect(parseStats(JSON.stringify({ v: 2 }))).toEqual(emptyStats());
    const withText = {
      ...emptyStats(),
      results: [{ ...result(), text: "hi" }],
    };
    expect(parseStats(JSON.stringify(withText))).toEqual(emptyStats());
    const ok = addResult(emptyStats(), result());
    expect(parseStats(JSON.stringify(ok))).toEqual(ok);
  });

  it("key totals outside COUNTED_CHARS make the store read as empty", () => {
    const ok = addResult(emptyStats(), result());
    for (const k of ["é", "€", "aa", "A", " "]) {
      const bad = { ...ok, keys: { a: [3, 1], [k]: [1, 0] } };
      expect(parseStats(JSON.stringify(bad))).toEqual(emptyStats());
    }
    for (const k of ["a", "7", ";", "~"]) {
      const good = { ...ok, keys: { [k]: [2, 1] } };
      expect(parseStats(JSON.stringify(good))).toEqual(good);
    }
  });

  it("mode2: quote length group, never the quote id; custom/zen by name", () => {
    expect(statsMode2("quote", "1234", 0)).toBe("short");
    expect(statsMode2("quote", "1234", 3)).toBe("thicc");
    expect(statsMode2("quote", "1234", undefined)).toBe("any");
    expect(statsMode2("custom", "some custom text", undefined)).toBe("custom");
    expect(statsMode2("zen", "zen", undefined)).toBe("zen");
    expect(statsMode2("time", "30", undefined)).toBe("30");
  });
});
