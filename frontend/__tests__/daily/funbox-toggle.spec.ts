// A funbox toggle during the daily applies to the player's saved funboxes
// (as outside the daily), never to the daily's empty list: real setters,
// persistence, funbox wrappers, command line list and daily controller.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/ts/multiplayer/feature-flags", async (orig) => ({
  ...(await orig<object>()),
  isFlagEnabled: (flag: string) => flag === "dailyChallenge",
}));
vi.mock("../../src/ts/test/test-logic", () => ({ restart: vi.fn() }));
vi.mock("../../src/ts/test/pace-caret", () => ({}));
vi.mock("../../src/ts/ape/config", () => ({
  saveConfig: vi.fn(async () => false),
}));
const notices = vi.hoisted(() => ({ notice: vi.fn() }));
vi.mock("../../src/ts/states/notifications", async (orig) => ({
  ...(await orig<object>()),
  showNoticeNotification: notices.notice,
}));

import type {
  Config as ConfigType,
  FunboxName,
} from "@monkeytype/schemas/configs";

import funboxCommands from "../../src/ts/commandline/lists/funbox";
import { configLS } from "../../src/ts/config/persistence";
import { setConfig, toggleFunbox } from "../../src/ts/config/setters";
import { Config } from "../../src/ts/config/store";
import { getDefaultConfig } from "../../src/ts/constants/default-config";
import {
  __resetDailyController,
  enterDaily,
  isDailyActive,
  leaveDaily,
} from "../../src/ts/daily/controller";
import * as Funbox from "../../src/ts/test/funbox/funbox";
import * as FunboxMemory from "../../src/ts/test/funbox/funbox-memory";

const PLAYER: Partial<ConfigType> = {
  mode: "time",
  time: 60,
  punctuation: true,
  numbers: true,
  difficulty: "expert",
  lazyMode: true,
  funbox: ["gibberish"],
};
const T = Date.UTC(2026, 11, 29, 12);

function stored(): ConfigType {
  return JSON.parse(localStorage.getItem("config") ?? "{}") as ConfigType;
}

function command(id: string): {
  exec: () => void;
  available?: () => boolean;
} {
  const sub = funboxCommands[0]?.subgroup;
  const cmd = sub?.list.find((c) => c.id === id);
  if (cmd === undefined) throw new Error(`no command ${id}`);
  return cmd as never;
}

function start(player: Partial<ConfigType> = PLAYER): void {
  Object.assign(Config, getDefaultConfig(), structuredClone(player));
  configLS.set(Config);
  localStorage.setItem("config", JSON.stringify(Config));
  enterDaily(T, false);
  expect(isDailyActive()).toBe(true);
  expect(Config.funbox).toEqual([]);
}

beforeEach(() => {
  __resetDailyController();
  localStorage.clear();
});

afterEach(() => {
  leaveDaily();
  vi.clearAllMocks();
  localStorage.clear();
});

describe("funbox toggle during the daily", () => {
  const entryPoints: [string, (fb: FunboxName) => void][] = [
    ["setters.toggleFunbox", (fb) => toggleFunbox(fb)],
    ["Funbox.toggleFunbox", (fb) => Funbox.toggleFunbox(fb)],
    ["command line", (fb) => command(`changeFunbox${fb}`).exec()],
  ];

  describe.each(entryPoints)("%s", (_name, toggle) => {
    it("adds a compatible funbox to the saved ones", () => {
      start();
      toggle("mirror");
      expect(isDailyActive()).toBe(false);
      expect(Config).toMatchObject({
        ...PLAYER,
        funbox: ["gibberish", "mirror"],
      });
      expect(stored()).toMatchObject({
        ...PLAYER,
        funbox: ["gibberish", "mirror"],
      });
    });

    it("picking a saved funbox leaves the daily with it still on", () => {
      start();
      toggle("gibberish");
      expect(isDailyActive()).toBe(false);
      expect(Config).toMatchObject(PLAYER);
      expect(stored()).toMatchObject(PLAYER);
    });

    it("refuses a funbox incompatible with the saved ones", () => {
      start();
      toggle("ascii");
      expect(notices.notice).toHaveBeenCalledWith(
        "Ascii funbox is not compatible with the current funbox selection",
      );
      expect(isDailyActive()).toBe(true);
      expect(Config.funbox).toEqual([]);
      expect(stored()).toMatchObject(PLAYER);
      leaveDaily();
      expect(Config).toMatchObject(PLAYER);
    });

    it("refuses a funbox incompatible with the restored mode", () => {
      // memory is fine in quote mode (the daily) but not in time mode
      start({ ...PLAYER, funbox: ["mirror"] });
      toggle("memory");
      expect(notices.notice).toHaveBeenCalledWith(
        expect.stringContaining("You can't enable memory"),
        expect.anything(),
      );
      expect(isDailyActive()).toBe(true);
      expect(stored()).toMatchObject({ ...PLAYER, funbox: ["mirror"] });
      leaveDaily();
      expect(Config).toMatchObject({ ...PLAYER, funbox: ["mirror"] });
    });

    it("refuses a funbox incompatible with restored punctuation", () => {
      // ascii is blocked by the player's punctuation, not by the daily
      start({ ...PLAYER, funbox: [] });
      toggle("ascii");
      expect(notices.notice).toHaveBeenCalledWith(
        expect.stringContaining("You can't enable ascii"),
        expect.anything(),
      );
      expect(isDailyActive()).toBe(true);
      expect(stored()).toMatchObject({ ...PLAYER, funbox: [] });
    });

    it("allows a funbox the daily's quote mode would block", () => {
      // ascii can't run in quote mode; the player's time mode is restored
      const player = { ...PLAYER, punctuation: false, numbers: false };
      start({ ...player, funbox: [] });
      toggle("ascii");
      expect(isDailyActive()).toBe(false);
      expect(Config).toMatchObject({ ...player, funbox: ["ascii"] });
      expect(stored()).toMatchObject({ ...player, funbox: ["ascii"] });
    });
  });

  it("uses a setting the player changed during the daily", () => {
    start();
    setConfig("punctuation", false);
    expect(isDailyActive()).toBe(true);
    toggleFunbox("mirror");
    expect(Config).toMatchObject({
      ...PLAYER,
      punctuation: false,
      funbox: ["gibberish", "mirror"],
    });
    expect(stored()).toMatchObject({
      ...PLAYER,
      punctuation: false,
      funbox: ["gibberish", "mirror"],
    });
  });

  it('"none" clears the saved funboxes and leaves the daily', () => {
    start({ ...PLAYER, funbox: ["gibberish", "mirror"] });
    command("changeFunboxNone").exec();
    expect(isDailyActive()).toBe(false);
    expect(Config).toMatchObject({ ...PLAYER, funbox: [] });
    expect(stored()).toMatchObject({ ...PLAYER, funbox: [] });
  });

  it("setFunbox([]) clears and leaves, like the command", () => {
    start();
    Funbox.setFunbox([]);
    expect(isDailyActive()).toBe(false);
    expect(stored()).toMatchObject({ ...PLAYER, funbox: [] });
  });

  it("command line availability follows the saved funboxes", () => {
    start();
    expect(command("changeFunboxascii").available?.()).toBe(false);
    expect(command("changeFunboxmirror").available?.()).toBe(true);
    expect(command("changeFunboxgibberish").available?.()).toBe(true);
  });

  it("internal nosave toggles and clears keep the daily", () => {
    start();
    setConfig("funbox", [], { nosave: true });
    expect(isDailyActive()).toBe(true);
    toggleFunbox("polyglot", true);
    toggleFunbox("polyglot", true);
    expect(stored()).toMatchObject(PLAYER);
    leaveDaily();
    expect(Config).toMatchObject(PLAYER);
  });
});

describe("funbox toggle outside the daily (unchanged)", () => {
  beforeEach(() => {
    Object.assign(Config, getDefaultConfig(), structuredClone(PLAYER));
    configLS.set(Config);
    localStorage.setItem("config", JSON.stringify(Config));
  });

  it("adds and removes", () => {
    toggleFunbox("mirror");
    expect(stored().funbox).toEqual(["gibberish", "mirror"]);
    toggleFunbox("gibberish");
    expect(Config.funbox).toEqual(["mirror"]);
    expect(stored().funbox).toEqual(["mirror"]);
  });

  it("refuses incompatible funboxes", () => {
    Funbox.toggleFunbox("ascii");
    expect(notices.notice).toHaveBeenCalledWith(
      "Ascii funbox is not compatible with the current funbox selection",
    );
    toggleFunbox("memory");
    expect(Config.funbox).toEqual(["gibberish"]);
    expect(stored().funbox).toEqual(["gibberish"]);
  });

  it('"none" clears', () => {
    command("changeFunboxNone").exec();
    expect(Config.funbox).toEqual([]);
    expect(stored().funbox).toEqual([]);
  });
});

describe("daily funbox toggle with real funbox memory", () => {
  // the memory funbox remembers the player's mode when it is applied (as
  // TestLogic.restart does). Restoring it inside the daily would leave the
  // daily before the toggle is checked
  const MEMORY: Partial<ConfigType> = {
    ...PLAYER,
    mode: "words",
    words: 50,
    funbox: ["memory"],
  };

  async function startWithMemory(): Promise<void> {
    FunboxMemory.load(); // forget other tests' remembered settings
    Object.assign(Config, getDefaultConfig(), structuredClone(MEMORY));
    configLS.set(Config);
    localStorage.setItem("config", JSON.stringify(Config));
    await Funbox.rememberSettings();
    enterDaily(T, false);
    expect(isDailyActive()).toBe(true);
    expect(Config.mode).toBe("quote");
  }

  afterEach(() => FunboxMemory.load());

  const entryPoints: [string, (fb: FunboxName) => void][] = [
    ["Funbox.toggleFunbox", (fb) => Funbox.toggleFunbox(fb)],
    ["command line", (fb) => command(`changeFunbox${fb}`).exec()],
  ];

  describe.each(entryPoints)("%s", (_name, toggle) => {
    it("a refused toggle keeps the daily and the saved settings", async () => {
      await startWithMemory();
      // read ahead also changes word visibility: incompatible with memory
      toggle("read_ahead");
      expect(notices.notice).toHaveBeenCalledWith(
        "Read ahead funbox is not compatible with the current funbox selection",
      );
      expect(isDailyActive()).toBe(true);
      expect(Config).toMatchObject({ mode: "quote", funbox: [] });
      expect(stored()).toMatchObject(MEMORY);
      leaveDaily();
      expect(Config).toMatchObject(MEMORY);
    });

    it("a compatible toggle adds to the saved funboxes", async () => {
      await startWithMemory();
      toggle("mirror");
      expect(isDailyActive()).toBe(false);
      const want = { ...MEMORY, funbox: ["memory", "mirror"] };
      expect(Config).toMatchObject(want);
      expect(stored()).toMatchObject(want);
    });
  });

  it('"none" restores the real settings, then clears the funboxes', async () => {
    await startWithMemory();
    command("changeFunboxNone").exec();
    expect(isDailyActive()).toBe(false);
    expect(Config).toMatchObject({ ...MEMORY, funbox: [] });
    expect(stored()).toMatchObject({ ...MEMORY, funbox: [] });
  });
});
