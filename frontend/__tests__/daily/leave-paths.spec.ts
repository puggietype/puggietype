// Every way out of the daily ends with the player's settings, live and in
// localStorage: real setters (overrideValue, overrideConfig, isBlocked),
// persistence and daily controller together.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/ts/ape/config", () => ({
  saveConfig: vi.fn(async () => false),
  saveConfigSilently: vi.fn(async () => 0),
  deleteConfig: vi.fn(async () => undefined),
}));
vi.mock("../../src/ts/multiplayer/feature-flags", async (orig) => ({
  ...(await orig<object>()),
  isFlagEnabled: (flag: string) => flag === "dailyChallenge",
}));
vi.mock("../../src/ts/test/test-logic", () => ({ restart: vi.fn() }));
vi.mock("../../src/ts/test/pace-caret", () => ({}));

import type { Config as ConfigType } from "@monkeytype/schemas/configs";

import { configLS } from "../../src/ts/config/persistence";
import { setConfig, toggleFunbox } from "../../src/ts/config/setters";
import { Config } from "../../src/ts/config/store";
import { getConfigChanges } from "../../src/ts/config/utils";
import { getDefaultConfig } from "../../src/ts/constants/default-config";
import {
  __resetDailyController,
  enterDaily,
  isDailyActive,
  leaveDaily,
} from "../../src/ts/daily/controller";

// the N1 repro settings
const PLAYER: Partial<ConfigType> = {
  mode: "time",
  time: 60,
  punctuation: true,
  numbers: true,
  difficulty: "expert",
};
const T = Date.UTC(2026, 11, 29, 12);

function stored(): ConfigType {
  return JSON.parse(localStorage.getItem("config") ?? "{}") as ConfigType;
}

/** live config and localStorage both match */
function expectBoth(expected: Partial<ConfigType>): void {
  expect(isDailyActive()).toBe(false);
  expect(Config).toMatchObject(expected);
  expect(stored()).toMatchObject(expected);
}

function start(player: Partial<ConfigType> = PLAYER): void {
  __resetDailyController();
  localStorage.clear();
  Object.assign(Config, getDefaultConfig(), structuredClone(player));
  configLS.set(Config);
  enterDaily(T, false);
  expect(Config).toMatchObject({ mode: "quote", punctuation: false });
}

beforeEach(() => start());

afterEach(() => {
  leaveDaily();
  vi.clearAllMocks();
  localStorage.clear();
});

describe("daily: picking a mode (desktop and mobile mode buttons)", () => {
  // N1: punctuation and numbers were restored while the live mode was quote
  it.each(["time", "words"] as const)(
    "%s keeps punctuation, numbers and difficulty",
    (mode) => {
      leaveDaily({ mode });
      expectBoth({ ...PLAYER, mode });
    },
  );

  it.each(["quote", "zen", "custom"] as const)(
    "%s turns punctuation and numbers off, like outside the daily",
    (mode) => {
      leaveDaily({ mode });
      expectBoth({
        ...PLAYER,
        mode,
        punctuation: false,
        numbers: false,
      });
    },
  );

  it("the mode is saved even when everything equals the snapshot", () => {
    start({ ...getDefaultConfig(), mode: "quote", difficulty: "normal" });
    leaveDaily({ mode: "quote" });
    expectBoth({ mode: "quote", language: "english" });
    start({ ...getDefaultConfig(), mode: "time" });
    leaveDaily({ mode: "time" });
    expectBoth({ mode: "time", punctuation: false });
  });

  it("a funbox that needs a word mode comes back with it", () => {
    // gibberish can't run in quote mode: restored under the real mode
    start({ ...PLAYER, funbox: ["gibberish"] });
    expect(Config.funbox).toEqual([]);
    expect(stored().funbox).toEqual(["gibberish"]);
    leaveDaily({ mode: "words" });
    expectBoth({ ...PLAYER, mode: "words", funbox: ["gibberish"] });
  });

  it("a mode the player's funbox can't run is refused, as outside the daily", () => {
    start({ ...PLAYER, funbox: ["gibberish"] });
    leaveDaily({ mode: "quote" });
    expectBoth({ ...PLAYER, funbox: ["gibberish"] });
  });
});

describe("daily: other leave paths", () => {
  it.each([
    ["leave button / navigation / multiplayer", {}],
    ["result banner", { restart: true }],
  ])("%s restores everything", (_name, options) => {
    leaveDaily(options);
    expectBoth(PLAYER);
  });

  it.each([
    ["mode (command line)", "mode", "words", { mode: "words" }],
    ["time value", "time", 30, { time: 30 }],
    ["words value", "words", 25, { mode: "words", words: 25 }],
    ["difficulty", "difficulty", "master", { difficulty: "master" }],
    ["language", "language", "english_1k", { language: "english_1k" }],
    ["stop on error", "stopOnError", "letter", { stopOnError: "letter" }],
    ["lazy mode", "lazyMode", true, { lazyMode: true }],
    ["funbox", "funbox", ["mirror"], { funbox: ["mirror"] }],
  ] as const)(
    "changing %s leaves with the real mode first",
    (_name, key, value, expected) => {
      setConfig(key, value as never);
      expectBoth({ ...PLAYER, ...(expected as Partial<ConfigType>) });
    },
  );

  it("toggling a funbox leaves with the real mode first", () => {
    toggleFunbox("mirror");
    expectBoth({ ...PLAYER, funbox: ["mirror"] });
  });

  it.each([
    ["quote length", [2]],
    ["quote search", [-2]],
  ] as const)("a %s pick stays in quote mode", (_name, quoteLength) => {
    setConfig("quoteLength", [...quoteLength]);
    expectBoth({
      ...PLAYER,
      mode: "quote",
      quoteLength: [...quoteLength],
      punctuation: false,
      numbers: false,
    });
  });

  it("a setting the player changed during the daily survives the restore", () => {
    // stop on error (word) would turn the player's confidence mode off
    start({ ...PLAYER, stopOnError: "word" });
    setConfig("confidenceMode", "on");
    leaveDaily();
    expectBoth({ ...PLAYER, confidenceMode: "on", stopOnError: "off" });
  });
});

describe("daily: saving a preset", () => {
  it("reads the player's real settings", () => {
    const changes = getConfigChanges();
    // mode time is the default, so not a change
    expect(changes.mode).toBeUndefined();
    expect(changes).toMatchObject({
      punctuation: true,
      numbers: true,
      difficulty: "expert",
    });
    expect(isDailyActive()).toBe(true);
  });
});
