import { beforeEach, describe, expect, it, vi } from "vitest";

const gate = vi.hoisted(() => ({ flag: true, kids: false }));

vi.mock("../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) => flag === "personalStats" && gate.flag,
}));
vi.mock("../../src/ts/multiplayer/store", () => ({
  kidsFlow: () => gate.kids,
}));
vi.mock("../../src/ts/states/notifications", () => ({
  showErrorNotification: vi.fn(),
}));

import { STATS_OPT_IN_KEY } from "../../src/ts/stats/opt-in";
import { recordStatsResult, toStatsResult } from "../../src/ts/stats/record";
import { resetStats } from "../../src/ts/stats/storage";
import { STATS_STORAGE_KEY } from "../../src/ts/stats/store";

const T = new Date(2026, 11, 4, 12).getTime();

type Input = Parameters<typeof toStatsResult>[0];

const ce: Input = {
  timestamp: T,
  mode: "words",
  mode2: "10",
  language: "english",
  punctuation: false,
  numbers: false,
  wpm: 72.5,
  rawWpm: 75,
  acc: 97.1,
  consistency: 80,
  testDuration: 8.4,
};

const eventLog = {
  context: { targetWords: ["the ", "cat"] },
  events: [
    {
      type: "input",
      testMs: 0,
      data: {
        inputType: "insertText",
        data: "t",
        correct: true,
        wordIndex: 0,
        charIndex: 0,
        inputValue: "t",
      },
    },
    {
      type: "input",
      testMs: 1,
      data: {
        inputType: "insertText",
        data: "j",
        correct: false,
        wordIndex: 0,
        charIndex: 1,
        inputValue: "tj",
      },
    },
  ],
} as never;

function stored(): unknown {
  const raw = localStorage.getItem(STATS_STORAGE_KEY);
  return raw === null ? null : JSON.parse(raw);
}

describe("recordStatsResult", () => {
  beforeEach(() => {
    gate.flag = true;
    gate.kids = false;
    resetStats();
    localStorage.clear();
    // the player turned keep stats on (opt-in.spec covers it off)
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
  });

  it("stores the result, day and key totals when enabled", () => {
    recordStatsResult(ce, eventLog);
    expect(stored()).toMatchObject({
      v: 1,
      results: [
        { t: T, mode: "words", mode2: "10", wpm: 72.5, con: 80, dur: 8.4 },
      ],
      pbs: { "words|10|english|false|false": { wpm: 72.5 } },
      days: ["2026-12-04"],
      keys: { t: [1, 0], h: [1, 1] },
    });
  });

  it("flag off: writes nothing", () => {
    gate.flag = false;
    recordStatsResult(ce, eventLog);
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
  });

  it("kids flow: writes nothing", () => {
    gate.kids = true;
    recordStatsResult(ce, eventLog);
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
  });

  it("never throws", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() =>
      recordStatsResult(ce, { context: {}, events: null } as never),
    ).not.toThrow();
    spy.mockRestore();
  });

  it("quote keeps the length group, never the id or text", () => {
    const r = toStatsResult({
      ...ce,
      mode: "quote",
      mode2: "4821",
      quoteLength: 1,
    });
    expect(r.mode2).toBe("medium");
    expect(JSON.stringify(r)).not.toContain("4821");
    expect(
      toStatsResult({ ...ce, mode: "custom", mode2: "custom" }).mode2,
    ).toBe("custom");
  });
});
