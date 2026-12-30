import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  config: {} as Record<string, unknown>,
  saved: [] as Record<string, unknown>[],
  savedKeys: [] as string[],
  restarts: 0,
  flag: true,
}));

vi.mock("../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) => flag === "dailyChallenge" && h.flag,
}));
vi.mock("../../src/ts/config/store", () => ({ Config: h.config }));
vi.mock("../../src/ts/events/test", () => ({
  restartTestEvent: { dispatch: () => h.restarts++ },
}));
vi.mock("../../src/ts/config/setters", async () => {
  const { configEvent } = await import("../../src/ts/events/config");
  return {
    setConfig: (key: string, value: unknown, opts?: { nosave?: boolean }) => {
      const previousValue = h.config[key];
      h.config[key] = value;
      if (opts?.nosave !== true) {
        h.saved.push({ ...h.config });
        h.savedKeys.push(key);
      }
      configEvent.dispatch({
        key,
        newValue: value,
        previousValue,
        nosave: opts?.nosave,
      } as never);
      return true;
    },
  };
});

import {
  __resetDailyController,
  enterDaily,
  getDailyDay,
  getDailyQuote,
  isDailyActive,
  leaveDaily,
  markDailyTestStart,
  takeDailyRunDay,
} from "../../src/ts/daily/controller";
import { getPersistentConfig } from "../../src/ts/config/persistent";
import { setConfig } from "../../src/ts/config/setters";
import { DAILY_ALLOWLIST } from "../../src/ts/daily/allowlist";
import { configEvent } from "../../src/ts/events/config";

const PLAYER = {
  mode: "time",
  language: "spanish",
  quoteLength: [1],
  difficulty: "master",
  punctuation: true,
  numbers: true,
  stopOnError: "word",
  lazyMode: true,
  britishEnglish: true,
  funbox: ["mirror"],
  confidenceMode: "max",
  blindMode: true,
  freedomMode: true,
  time: 60,
};

const T = Date.UTC(2026, 11, 29, 23, 59);
const text = "a calm sentence about typing practice ".repeat(5).trim();
// real allowlisted ids: the daily pool only keeps reviewed quotes
const quotes = DAILY_ALLOWLIST.slice(0, 4).map((id) => ({
  id,
  text,
  source: "Someone",
  length: text.length,
}));

describe("daily controller", () => {
  beforeEach(() => {
    __resetDailyController();
    for (const k of Object.keys(h.config)) Reflect.deleteProperty(h.config, k);
    Object.assign(h.config, structuredClone(PLAYER));
    h.saved.length = 0;
    h.savedKeys.length = 0;
    h.restarts = 0;
    h.flag = true;
  });

  it("enter normalizes without saving; leave restores the snapshot", () => {
    expect(enterDaily(T)).toBe(true);
    expect(isDailyActive()).toBe(true);
    expect(getDailyDay()).toBe("2026-12-29");
    expect(h.config).toMatchObject({
      mode: "quote",
      language: "english",
      difficulty: "normal",
      stopOnError: "off",
      lazyMode: false,
      britishEnglish: false,
      funbox: [],
      // not locked: kept as is
      punctuation: true,
      blindMode: true,
    });
    expect(h.saved).toHaveLength(0);
    expect(h.restarts).toBe(1);
    leaveDaily({ restart: true });
    expect(isDailyActive()).toBe(false);
    expect(h.config).toEqual(PLAYER);
    expect(h.saved.at(-1)).toEqual(PLAYER);
    expect(h.restarts).toBe(2);
  });

  it("is a no-op with the flag off", () => {
    h.flag = false;
    expect(enterDaily(T)).toBe(false);
    expect(h.config).toEqual(PLAYER);
  });

  it("another mode leaves the daily and keeps the new mode", () => {
    enterDaily(T);
    setConfig("mode", "words");
    expect(isDailyActive()).toBe(false);
    expect(h.config["mode"]).toBe("words");
    expect(h.config["language"]).toBe("spanish");
    expect(h.config["funbox"]).toEqual(["mirror"]);
  });

  it("a quote length pick leaves but stays in quote mode", () => {
    enterDaily(T);
    setConfig("quoteLength", [2]);
    expect(isDailyActive()).toBe(false);
    expect(h.config["mode"]).toBe("quote");
    expect(h.config["quoteLength"]).toEqual([2]);
    expect(h.config["language"]).toBe("spanish");
    // quote mode is saved as the player's own choice now
    // (the real setter saves only the changed key)
    expect(h.savedKeys).toEqual(
      expect.arrayContaining(["quoteLength", "mode"]),
    );
  });

  it("the persistent config shows the player's real settings", () => {
    expect(getPersistentConfig()).toBe(h.config);
    enterDaily(T);
    setConfig("time", 15);
    setConfig("punctuation", false);
    expect(isDailyActive()).toBe(true);
    expect(h.config["mode"]).toBe("quote");
    expect(getPersistentConfig()).toMatchObject({
      ...PLAYER,
      time: 15,
      // changed by the player during the daily: their choice
      punctuation: false,
    });
    leaveDaily();
    expect(getPersistentConfig()).toBe(h.config);
  });

  it("a background full config change keeps the daily on a new base", () => {
    enterDaily(T);
    h.restarts = 0;
    configEvent.dispatch({ key: "fullConfigChange", background: true });
    // the synced config (built on the real settings) sets every key
    const synced = { ...PLAYER, mode: "words", language: "french" };
    for (const [k, v] of Object.entries(synced)) {
      setConfig(k as Parameters<typeof setConfig>[0], v as never, {
        nosave: true,
      });
    }
    configEvent.dispatch({ key: "fullConfigChangeFinished" });
    expect(isDailyActive()).toBe(true);
    expect(h.config).toMatchObject({ mode: "quote", language: "english" });
    expect(h.restarts).toBe(1);
    expect(getPersistentConfig()).toMatchObject({
      mode: "words",
      language: "french",
      difficulty: "master",
    });
    leaveDaily();
    expect(h.config).toMatchObject({
      mode: "words",
      language: "french",
      difficulty: "master",
    });
  });

  it("a snapshot setting changed during the daily is not reverted", () => {
    enterDaily(T);
    setConfig("punctuation", false);
    expect(isDailyActive()).toBe(true);
    leaveDaily();
    expect(h.config["punctuation"]).toBe(false);
    expect(h.config["mode"]).toBe("time");
  });

  it("a full config change (preset, account) wins and ends the daily", () => {
    enterDaily(T);
    configEvent.dispatch({ key: "fullConfigChange" });
    expect(isDailyActive()).toBe(false);
    expect(h.config["mode"]).toBe("quote");
  });

  it("retries replay the same quote; a midnight run counts for its day", () => {
    enterDaily(T);
    const a = getDailyQuote(quotes);
    markDailyTestStart();
    // the clock passes midnight mid-run; retries still use the loaded day
    expect(getDailyQuote(quotes)).toBe(a);
    expect(takeDailyRunDay({ mode: "quote", language: "english" })).toBe(
      "2026-12-29",
    );
    // taken once
    expect(
      takeDailyRunDay({ mode: "quote", language: "english" }),
    ).toBeUndefined();
    // the new day only after re-entering
    enterDaily(T + 2 * 60_000);
    expect(getDailyDay()).toBe("2026-12-30");
    expect(isDailyActive()).toBe(true);
    // not a daily run when off
    leaveDaily();
    markDailyTestStart();
    expect(
      takeDailyRunDay({ mode: "quote", language: "english" }),
    ).toBeUndefined();
  });
});
