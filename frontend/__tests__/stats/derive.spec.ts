import { afterEach, describe, expect, it, vi } from "vitest";
import {
  charsTyped,
  filterResults,
  formatStat,
  keyTotalsFromEvents,
  pbCards,
  rollingAverage,
  StatsInputEvent,
  streaks,
  stripDays,
  tiles,
  tooltipLabel,
  trendSummary,
  weakKeys,
} from "../../src/ts/stats/derive";
import {
  addResult,
  emptyStats,
  localDay,
  StatsResult,
} from "../../src/ts/stats/store";

const DAY = 86_400_000;

function ins(
  wordIndex: number,
  charIndex: number,
  data: string,
  correct: boolean,
  extra: Partial<StatsInputEvent["data"]> = {},
): StatsInputEvent {
  return {
    type: "input",
    data: {
      inputType: "insertText",
      data,
      correct,
      wordIndex,
      charIndex,
      ...extra,
    },
  };
}

function del(wordIndex: number, charIndex: number): StatsInputEvent {
  return {
    type: "input",
    data: { inputType: "deleteContentBackward", wordIndex, charIndex },
  };
}

function result(over: Partial<StatsResult> = {}): StatsResult {
  return {
    t: Date.now(),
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

describe("keyTotalsFromEvents", () => {
  const words = ["hat ", "Go, "];

  it("counts each typed target char, misses when incorrect", () => {
    const keys = keyTotalsFromEvents(
      [ins(0, 0, "h", true), ins(0, 1, "s", false), ins(0, 2, "t", true)],
      words,
    );
    expect(keys).toEqual({ h: [1, 0], a: [1, 1], t: [1, 0] });
  });

  it("correction after backspace counts the retry", () => {
    const keys = keyTotalsFromEvents(
      [
        ins(0, 0, "h", true),
        ins(0, 1, "s", false),
        del(0, 1),
        ins(0, 1, "a", true),
      ],
      words,
    );
    expect(keys["a"]).toEqual([2, 1]);
  });

  it("uppercase targets fold to lowercase; punctuation counts", () => {
    const keys = keyTotalsFromEvents(
      [
        ins(1, 0, "g", false),
        ins(1, 0, "G", true),
        ins(1, 1, "o", true),
        ins(1, 2, ",", true),
      ],
      words,
    );
    expect(keys).toEqual({ g: [2, 1], o: [1, 0], ",": [1, 0] });
    expect(keys["G"]).toBeUndefined();
  });

  it("ignores spaces, word commits, extra letters, automatic and IME events", () => {
    const keys = keyTotalsFromEvents(
      [
        ins(0, 3, " ", true, { commitsWord: true }),
        ins(0, 3, "x", false), // extra letter: target is the commit space
        ins(0, 7, "y", false), // way past the word
        ins(0, 0, "h", true, { automatic: true }),
        ins(0, 1, "a", true, { isCompositionEnding: true }),
        {
          type: "input",
          data: {
            inputType: "insertCompositionText",
            data: "a",
            correct: true,
            wordIndex: 0,
            charIndex: 1,
          },
        },
        { type: "keydown", data: {} },
        ins(5, 0, "z", false), // no such word
      ],
      words,
    );
    expect(keys).toEqual({});
  });

  it("ignores chars outside the fixed set", () => {
    expect(keyTotalsFromEvents([ins(0, 0, "é", false)], ["é "])).toEqual({});
  });
});

describe("streaks", () => {
  afterEach(() => vi.useRealTimers());

  const at = (y: number, m: number, d: number, h = 12): number =>
    new Date(y, m - 1, d, h).getTime();

  it("current counts back from today or yesterday; best is the longest run", () => {
    const days = [
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
      "2026-11-10",
      "2026-11-11",
    ];
    expect(streaks(days, at(2026, 11, 11))).toMatchObject({
      current: 2,
      best: 3,
    });
    expect(streaks(days, at(2026, 11, 12))).toMatchObject({ current: 2 });
    expect(streaks(days, at(2026, 11, 13))).toMatchObject({
      current: 0,
      best: 3,
    });
    expect(streaks([], at(2026, 11, 13))).toEqual({
      current: 0,
      best: 0,
      last30: 0,
    });
  });

  it("uses local days: 23:59 and 00:01 are consecutive days", () => {
    const days = [
      localDay(at(2026, 11, 1, 23) + 59 * 60_000),
      localDay(at(2026, 11, 2, 0) + 60_000),
    ];
    expect(days).toEqual(["2026-11-01", "2026-11-02"]);
    expect(streaks(days, at(2026, 11, 2, 0) + 120_000).current).toBe(2);
  });

  it("survives DST changes (23h and 25h days)", () => {
    // spring forward / fall back weekends in both hemispheres
    const days = [
      "2026-03-07",
      "2026-03-08",
      "2026-03-09",
      "2026-03-28",
      "2026-03-29",
      "2026-03-30",
    ];
    expect(streaks(days, at(2026, 3, 30, 0) + 30 * 60_000).best).toBe(3);
    const fall = [
      "2026-10-24",
      "2026-10-25",
      "2026-10-26",
      "2026-10-31",
      "2026-11-01",
      "2026-11-02",
    ];
    expect(streaks(fall, at(2026, 11, 2, 23)).current).toBe(3);
  });

  it("days active in the last 30 days", () => {
    const now = at(2026, 12, 4);
    expect(
      streaks(["2026-12-04", "2026-11-05", "2026-11-04", "2026-12-05"], now)
        .last30,
    ).toBe(2);
  });
});

describe("stripDays", () => {
  it("30 days oldest first with labels", () => {
    const now = new Date(2026, 11, 4, 12).getTime();
    let s = addResult(emptyStats(), result({ t: now }));
    s = addResult(s, result({ t: now - 1000 }));
    s = addResult(s, result({ t: now - DAY }));
    const strip = stripDays(s, now);
    expect(strip).toHaveLength(30);
    expect(strip.at(-1)).toEqual({
      day: "2026-12-04",
      tests: 2,
      label: "Dec 4: 2 tests",
    });
    expect(strip.at(-2)?.label).toBe("Dec 3: 1 test");
    expect(strip[0]?.label).toBe("Nov 5: no tests");
  });

  it("a practice day whose results rotated out still shows active", () => {
    const now = new Date(2026, 11, 4, 12).getTime();
    const s = { ...emptyStats(), days: ["2026-12-01"] };
    expect(stripDays(s, now).find((d) => d.day === "2026-12-01")?.tests).toBe(
      1,
    );
  });
});

describe("summaries", () => {
  it("tiles: last 10 averages, best pb, time typing", () => {
    let s = emptyStats();
    for (let i = 0; i < 15; i++) {
      s = addResult(
        s,
        result({ wpm: i < 5 ? 10 : 50, acc: 90, t: Date.now() - (15 - i) }),
      );
    }
    const t = tiles(s, Date.now());
    expect(t).toMatchObject({
      tests: 15,
      timeTyping: 450,
      avgWpm: 50,
      bestWpm: 50,
      avgAcc: 90,
      streak: 1,
    });
    expect(tiles(emptyStats(), Date.now())).toMatchObject({
      tests: 0,
      avgWpm: null,
      bestWpm: null,
    });
  });

  it("trend summary compares first and last 10", () => {
    const up = [...Array(10).fill(60), ...Array(10).fill(68)];
    expect(trendSummary(up, "wpm")).toBe(
      "your last 10 tests average 8 wpm higher than your first 10.",
    );
    expect(
      trendSummary([...Array(10).fill(98), ...Array(10).fill(95)], "%"),
    ).toBe("your last 10 tests average 3% lower than your first 10.");
    expect(trendSummary(Array(20).fill(50), "wpm")).toContain("the same speed");
    expect(trendSummary(Array(19).fill(50), "wpm")).toBeNull();
  });

  it("rolling average and filters", () => {
    expect(rollingAverage([10, 20, 30], 2)).toEqual([10, 15, 25]);
    const rs = [
      result({ mode: "words" }),
      ...Array.from({ length: 30 }, () => result()),
    ];
    expect(filterResults(rs, "words", "all")).toHaveLength(1);
    expect(filterResults(rs, "all", 25)).toHaveLength(25);
    expect(filterResults(rs, "time", 100)).toHaveLength(30);
  });

  it("weak keys: min 30 typed, highest miss rate first, up to 8", () => {
    const keys: Record<string, [number, number]> = {
      a: [100, 5],
      b: [29, 20],
      c: [40, 10],
      d: [50, 0],
    };
    for (const ch of "efghijklm") keys[ch] = [30, 4];
    keys["n"] = [2000, 0];
    const weak = weakKeys(keys);
    expect(weak).toHaveLength(8);
    expect(weak[0]).toEqual({ char: "c", typed: 40, missRate: 0.25 });
    expect(weak.map((w) => w.char)).not.toContain("b");
    expect(weak.map((w) => w.char)).not.toContain("d");
    expect(charsTyped({ a: [3, 1], b: [2, 0] })).toBe(5);
  });

  it("weak keys: only keys above the player's own average miss rate", () => {
    const keys: Record<string, [number, number]> = {
      a: [1000, 20],
      e: [1000, 20],
      q: [50, 9],
    };
    expect(weakKeys(keys).map((w) => w.char)).toEqual(["q"]);
    expect(weakKeys({ a: [100, 2], e: [100, 2] })).toEqual([]);
  });

  it("chart tooltip and table round the same way (TBL-ROUND01)", () => {
    expect(formatStat(67.46, "speed")).toBe("67");
    expect(formatStat(96.5, "accuracy")).toBe("97%");
    expect(tooltipLabel("wpm", 67.46, "speed")).toBe("wpm: 67");
    expect(tooltipLabel("average of 10", 95.04, "accuracy")).toBe(
      "average of 10: 95%",
    );
    expect(tooltipLabel(undefined, 50.5, "speed")).toBe(": 51");
  });

  it("pb cards: on a full wpm + accuracy tie the earlier best stays (M05)", () => {
    let s = addResult(
      emptyStats(),
      result({ mode2: "30", wpm: 80, acc: 96, t: 1000 }),
    );
    s = addResult(
      s,
      result({ mode2: "30", wpm: 80, acc: 96, punc: true, t: 2000 }),
    );
    s = addResult(
      s,
      result({ mode2: "30", wpm: 80, acc: 95, num: true, t: 3000 }),
    );
    const card = pbCards(s.pbs)[1];
    expect(card?.best).toMatchObject({
      wpm: 80,
      acc: 96,
      t: 1000,
      punc: false,
    });
    s = addResult(
      s,
      result({ mode2: "30", wpm: 80, acc: 97, num: true, t: 4000 }),
    );
    expect(pbCards(s.pbs)[1]?.best).toMatchObject({ acc: 97, num: true });
  });

  it("pb cards: best variant per slot, empty when missing", () => {
    let s = addResult(emptyStats(), result({ mode2: "30", wpm: 70 }));
    s = addResult(s, result({ mode2: "30", wpm: 90, punc: true }));
    s = addResult(s, result({ mode: "quote", mode2: "short", wpm: 60 }));
    s = addResult(
      s,
      result({ mode: "quote", mode2: "long", wpm: 65, lang: "spanish" }),
    );
    const cards = pbCards(s.pbs);
    expect(cards).toHaveLength(10);
    expect(cards[1]?.best).toMatchObject({
      wpm: 90,
      punc: true,
      num: false,
      lang: "english",
    });
    expect(cards[0]?.best).toBeNull();
    expect(cards.find((c) => c.mode === "quote")?.best).toMatchObject({
      wpm: 65,
      lang: "spanish",
    });
    expect(cards.find((c) => c.mode === "custom")?.best).toBeNull();
  });
});
