import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/ts/states/notifications", () => ({
  showErrorNotification: vi.fn(),
}));

import { isFlagEnabled } from "../../src/ts/multiplayer/feature-flags";
import { statsEnabled } from "../../src/ts/stats/enabled";
import { STATS_OPT_IN_KEY } from "../../src/ts/stats/opt-in";
import { recordStatsResult, toStatsResult } from "../../src/ts/stats/record";
import { STATS_STORAGE_KEY } from "../../src/ts/stats/store";

// real flag resolution + real kids-flow marker (no mocks): the default-on
// state that ships, with the opt-in still off until the player presses it
const result: Parameters<typeof toStatsResult>[0] = {
  timestamp: new Date(2026, 11, 4, 12).getTime(),
  mode: "words",
  mode2: "10",
  language: "english",
  punctuation: false,
  numbers: false,
  wpm: 60,
  rawWpm: 62,
  acc: 95,
  consistency: 80,
  testDuration: 9,
};
const eventLog = {
  context: { targetWords: ["a"] },
  events: [
    {
      type: "input",
      testMs: 0,
      data: {
        inputType: "insertText",
        data: "a",
        correct: true,
        wordIndex: 0,
        charIndex: 0,
        inputValue: "a",
      },
    },
  ],
};

describe("personal stats default-on (real flags, no mocks)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("the flag is on by default, so the page, nav item and results link show", () => {
    expect(isFlagEnabled("personalStats")).toBe(true);
    expect(statsEnabled()).toBe(true);
  });

  it("opt-in still off by default: a finished test stores nothing", () => {
    recordStatsResult(result, eventLog as never);
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(STATS_OPT_IN_KEY)).toBeNull();
  });

  it("after the player turns it on, a finished test is saved", () => {
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    recordStatsResult(result, eventLog as never);
    expect(localStorage.getItem(STATS_STORAGE_KEY)).not.toBeNull();
  });

  it("kids flow: entry points hidden and nothing stored, even when opted in", () => {
    sessionStorage.setItem("puggie-kids-flow", "1");
    localStorage.setItem(STATS_OPT_IN_KEY, "true");
    expect(statsEnabled()).toBe(false);
    recordStatsResult(result, eventLog as never);
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
  });
});
