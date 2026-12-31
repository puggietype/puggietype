import { afterEach, describe, expect, it } from "vitest";

import {
  ATTEMPT_CAP,
  buildTextKey,
  compareAndRecord,
  createAttemptStore,
  formatComparison,
  formatDelta,
  isRaceAgainShortcut,
  lastRaceAgainComparison,
  raceAgainOffered,
  recordRaceAgainAttempt,
  repeatButtonLabel,
  setPendingTextKey,
  shouldHandleRaceAgainKey,
  speedUnitFor,
  TextKeyInput,
  __resetRaceAgain,
} from "../../src/ts/test/race-again";
import { Formatting } from "../../src/ts/utils/format";

const base: TextKeyInput = {
  mode: "words",
  mode2: "25",
  language: "english",
  punctuation: false,
  numbers: false,
  funbox: [],
  britishEnglish: false,
  quote: null,
  words: ["the", "quick", "brown"],
};

describe("buildTextKey", () => {
  it("words/time: same words and settings -> same key", () => {
    expect(buildTextKey(base)).toBe(
      buildTextKey({ ...base, words: [...base.words] }),
    );
    expect(buildTextKey(base)).toContain("the");
  });

  it("words/time: anything that changes the text changes the key", () => {
    const k = buildTextKey(base);
    for (const change of [
      { words: ["the", "quick", "browN"] },
      { words: ["the quick", "brown"] },
      { mode: "time", mode2: "25" },
      { mode2: "50" },
      { language: "english_1k" },
      { punctuation: true },
      { numbers: true },
      { funbox: ["rAnDoMcAsE"] },
    ] as Partial<TextKeyInput>[]) {
      expect(buildTextKey({ ...base, ...change })).not.toBe(k);
    }
  });

  it("funbox order doesn't matter", () => {
    expect(buildTextKey({ ...base, funbox: ["a", "b"] })).toBe(
      buildTextKey({ ...base, funbox: ["b", "a"] }),
    );
  });

  it("quote: language + id; British spelling only when the quote has it", () => {
    const quote = { id: 42, language: "english", hasBritishText: false };
    const q: TextKeyInput = { ...base, mode: "quote", mode2: "", quote };
    expect(buildTextKey(q)).toBe("quote|english|42||");
    // punctuation/numbers/words don't touch a quote
    expect(
      buildTextKey({ ...q, punctuation: true, numbers: true, words: ["x"] }),
    ).toBe(buildTextKey(q));
    expect(buildTextKey({ ...q, britishEnglish: true })).toBe(buildTextKey(q));
    const gb = { ...q, quote: { ...quote, hasBritishText: true } };
    expect(buildTextKey({ ...gb, britishEnglish: true })).not.toBe(
      buildTextKey(gb),
    );
    expect(buildTextKey({ ...q, quote: { ...quote, id: 43 } })).not.toBe(
      buildTextKey(q),
    );
    expect(
      buildTextKey({ ...q, quote: { ...quote, language: "german" } }),
    ).not.toBe(buildTextKey(q));
    expect(buildTextKey({ ...q, funbox: ["backwards"] })).not.toBe(
      buildTextKey(q),
    );
  });

  it("no key for other modes, a missing quote or no words", () => {
    expect(buildTextKey({ ...base, mode: "zen" })).toBeUndefined();
    expect(buildTextKey({ ...base, mode: "custom" })).toBeUndefined();
    expect(
      buildTextKey({ ...base, mode: "quote", quote: null }),
    ).toBeUndefined();
    expect(buildTextKey({ ...base, words: [] })).toBeUndefined();
  });
});

describe("attempt store", () => {
  it("records and looks up the latest attempt", () => {
    const store = createAttemptStore();
    store.record("a", { wpm: 60, acc: 95, timestamp: 1 });
    store.record("a", { wpm: 70, acc: 96, timestamp: 2 });
    expect(store.lookup("a")).toEqual({ wpm: 70, acc: 96, timestamp: 2 });
    expect(store.lookup("b")).toBeUndefined();
  });

  it(`caps at ${ATTEMPT_CAP} texts, dropping the least recently played`, () => {
    const store = createAttemptStore();
    for (let i = 0; i < ATTEMPT_CAP; i++) {
      store.record(`k${i}`, { wpm: i, acc: 100, timestamp: i });
    }
    // replaying k0 keeps it
    store.record("k0", { wpm: 1, acc: 100, timestamp: 100 });
    store.record("new", { wpm: 1, acc: 100, timestamp: 101 });
    expect(store.size()).toBe(ATTEMPT_CAP);
    expect(store.lookup("k0")).toBeDefined();
    expect(store.lookup("k1")).toBeUndefined();
    expect(store.lookup("new")).toBeDefined();
  });

  it("compareAndRecord: first run nothing, then the previous run; same run never", () => {
    const store = createAttemptStore(3);
    const a = { wpm: 60, acc: 95, timestamp: 1 };
    const b = { wpm: 64, acc: 94, timestamp: 2 };
    expect(compareAndRecord(store, "k", a)).toBeUndefined();
    expect(compareAndRecord(store, "k", b)).toEqual({
      previous: a,
      current: b,
    });
    // the same run recorded twice isn't compared with itself
    expect(compareAndRecord(store, "k", b)).toBeUndefined();
  });
});

describe("recordRaceAgainAttempt", () => {
  afterEach(() => __resetRaceAgain());

  it("compares runs of the same text only, and only eligible ones", () => {
    setPendingTextKey("k");
    recordRaceAgainAttempt(true, { wpm: 60, acc: 95, timestamp: 1 });
    expect(lastRaceAgainComparison()).toBeUndefined();

    setPendingTextKey("k");
    recordRaceAgainAttempt(true, { wpm: 66, acc: 97, timestamp: 2 });
    expect(lastRaceAgainComparison()).toMatchObject({
      t: 2,
      previous: { wpm: 60 },
      current: { wpm: 66 },
    });

    // ineligible (bailed out, daily, flag off): clears, records nothing
    setPendingTextKey("k");
    recordRaceAgainAttempt(false, { wpm: 10, acc: 50, timestamp: 3 });
    expect(lastRaceAgainComparison()).toBeUndefined();
    setPendingTextKey("k");
    recordRaceAgainAttempt(true, { wpm: 70, acc: 97, timestamp: 4 });
    expect(lastRaceAgainComparison()?.previous.wpm).toBe(66);

    // another text
    setPendingTextKey("other");
    recordRaceAgainAttempt(true, { wpm: 70, acc: 97, timestamp: 5 });
    expect(lastRaceAgainComparison()).toBeUndefined();
  });

  it("no pending key (flag off at init, zen, custom): nothing", () => {
    setPendingTextKey(undefined);
    recordRaceAgainAttempt(true, { wpm: 60, acc: 95, timestamp: 1 });
    expect(lastRaceAgainComparison()).toBeUndefined();
  });

  it("writes no storage", () => {
    localStorage.clear();
    sessionStorage.clear();
    setPendingTextKey("k");
    recordRaceAgainAttempt(true, { wpm: 60, acc: 95, timestamp: 1 });
    setPendingTextKey("k");
    recordRaceAgainAttempt(true, { wpm: 61, acc: 95, timestamp: 2 });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});

describe("formatting", () => {
  it("formatDelta: signed, rounded from shown values, 'same' for 0", () => {
    expect(formatDelta(66.4, 62.2)).toBe("+4");
    expect(formatDelta(95.2, 96.4)).toBe("\u22121");
    expect(formatDelta(62.4, 62.2)).toBe("same");
    // 62.6 shows 63, 62.4 shows 62
    expect(formatDelta(62.6, 62.4)).toBe("+1");
    expect(formatDelta(1.234, 1.2, 2)).toBe("+0.03");
    expect(formatDelta(1.2, 1.2, 2)).toBe("same");
  });

  it("formatComparison: both attempts and the change, lowercase unit", () => {
    const c = {
      previous: { wpm: 62.1, acc: 96.3, timestamp: 1 },
      current: { wpm: 66.2, acc: 95.1, timestamp: 2 },
    };
    expect(formatComparison(c)).toEqual({
      previous: { speed: "62", acc: "96%" },
      current: { speed: "66", acc: "95%" },
      unit: "wpm",
      speed: { dir: "up", text: "+4 wpm", spoken: "speed up 4 wpm" },
      acc: {
        dir: "down",
        text: "\u22121 pt acc",
        spoken: "accuracy down 1 point",
      },
    });
  });

  it("formatComparison: same, plural points, down speed", () => {
    const prev = { wpm: 134.2, acc: 97.1, timestamp: 1 };
    const same = formatComparison({
      previous: prev,
      current: { ...prev, timestamp: 2 },
    });
    expect(same.speed).toEqual({
      dir: "same",
      text: "same speed",
      spoken: "same speed",
    });
    expect(same.acc).toEqual({
      dir: "same",
      text: "same acc",
      spoken: "same accuracy",
    });
    const v = formatComparison({
      previous: prev,
      current: { wpm: 130, acc: 100, timestamp: 2 },
    });
    expect(v.speed).toEqual({
      dir: "down",
      text: "\u22124 wpm",
      spoken: "speed down 4 wpm",
    });
    expect(v.acc).toEqual({
      dir: "up",
      text: "+3 pts acc",
      spoken: "accuracy up 3 points",
    });
    // never "%" for an accuracy change, never "1 pts"
    expect(v.acc.text).not.toContain("%");
  });

  it("formatComparison: the user's speed unit", () => {
    const c = {
      previous: { wpm: 62.1, acc: 96.3, timestamp: 1 },
      current: { wpm: 66.2, acc: 95.1, timestamp: 2 },
    };
    const cpm = formatComparison(
      c,
      speedUnitFor("cpm", (w) => w * 5),
    );
    expect(cpm.previous.speed).toBe("311");
    expect(cpm.unit).toBe("cpm");
    expect(cpm.speed.text).toBe("+20 cpm");
    // like the main screen: integers for every unit unless decimals are on
    expect(speedUnitFor("wps", (w) => w / 60).decimals).toBe(0);
    const wps = formatComparison(
      c,
      speedUnitFor("wps", (w) => w / 60),
    );
    expect(wps.previous.speed).toBe("1");
    expect(wps.speed.text).toBe("same speed");
    const wpsDec = formatComparison(
      c,
      speedUnitFor("wps", (w) => w / 60, true),
    );
    // 1.035 shows 1.04 like format() (roundTo2); 1.1033 shows 1.10
    expect(wpsDec.previous.speed).toBe("1.04");
    expect(wpsDec.current.speed).toBe("1.10");
    expect(wpsDec.speed.text).toBe("+0.06 wps");
    expect(wpsDec.speed.spoken).toBe("speed up 0.06 wps");
  });

  it("formatComparison: accuracy floored like the main result (98.6 is 98%)", () => {
    // preview bug: main showed 98%, panel 99% (Math.round)
    const v = formatComparison({
      previous: { wpm: 60, acc: 97.4, timestamp: 1 },
      current: { wpm: 60, acc: 98.6, timestamp: 2 },
    });
    expect(v.current.acc).toBe("98%");
    expect(v.previous.acc).toBe("97%");
    // delta from the shown 98 − 97, not 98.6 − 97.4 rounded
    expect(v.acc).toEqual({
      dir: "up",
      text: "+1 pt acc",
      spoken: "accuracy up 1 point",
    });
    // 99.9 never shows as 100%; exactly 100 does
    const top = formatComparison({
      previous: { wpm: 60, acc: 99.9, timestamp: 1 },
      current: { wpm: 60, acc: 100, timestamp: 2 },
    });
    expect(top.previous.acc).toBe("99%");
    expect(top.current.acc).toBe("100%");
    expect(top.acc.spoken).toBe("accuracy up 1 point");
    // shown values differ by 1 even though raw diff rounds to 0
    const edge = formatComparison({
      previous: { wpm: 60.4, acc: 96.9, timestamp: 1 },
      current: { wpm: 60.6, acc: 97.1, timestamp: 2 },
    });
    expect(edge.acc.text).toBe("+1 pt acc");
    expect(edge.speed.text).toBe("+1 wpm");
  });

  it("formatComparison: matches the main screen's format() for every value", () => {
    for (const showDecimalPlaces of [false, true]) {
      const fmt = new Formatting({
        typingSpeedUnit: "wpm",
        alwaysShowDecimalPlaces: showDecimalPlaces,
      });
      for (const acc of [0, 50.5, 94.999, 97.4, 98.6, 99.5, 99.99, 100]) {
        for (const wpm of [0, 59.5, 62.444, 66.2, 134.2]) {
          const v = formatComparison(
            {
              previous: { wpm, acc, timestamp: 1 },
              current: { wpm, acc, timestamp: 2 },
            },
            speedUnitFor("wpm", (w) => w, showDecimalPlaces),
          );
          // ResultMainStats: exact 100 is "100%", else format().accuracy
          const mainAcc = acc === 100 ? "100%" : fmt.accuracy(acc);
          expect(v.current.acc).toBe(mainAcc);
          expect(v.current.speed).toBe(fmt.typingSpeed(wpm));
        }
      }
    }
  });

  it("formatComparison: decimal places on (alwaysShowDecimalPlaces)", () => {
    const v = formatComparison(
      {
        previous: { wpm: 62.1, acc: 96.304, timestamp: 1 },
        current: { wpm: 66.2, acc: 95.1, timestamp: 2 },
      },
      speedUnitFor("wpm", (w) => w, true),
    );
    expect(v.previous).toEqual({ speed: "62.10", acc: "96.30%" });
    expect(v.current).toEqual({ speed: "66.20", acc: "95.10%" });
    expect(v.speed.text).toBe("+4.10 wpm");
    expect(v.acc.text).toBe("\u22121.20 pts acc");
    expect(v.acc.spoken).toBe("accuracy down 1.20 points");
  });
});

describe("button", () => {
  it("offered for solo quote/words/time with the flag on", () => {
    for (const mode of ["quote", "words", "time"]) {
      expect(raceAgainOffered({ flag: true, mode, inMultiplayer: false })).toBe(
        true,
      );
      expect(
        raceAgainOffered({ flag: false, mode, inMultiplayer: false }),
      ).toBe(false);
      expect(raceAgainOffered({ flag: true, mode, inMultiplayer: true })).toBe(
        false,
      );
    }
    for (const mode of ["quote", "words", "time"]) {
      // daily challenge: its banner has its own try again
      expect(
        raceAgainOffered({
          flag: true,
          mode,
          inMultiplayer: false,
          daily: true,
        }),
      ).toBe(false);
    }
    for (const mode of ["zen", "custom", ""]) {
      expect(raceAgainOffered({ flag: true, mode, inMultiplayer: false })).toBe(
        false,
      );
    }
  });

  it("label", () => {
    expect(repeatButtonLabel(true)).toEqual({
      label: "Race this again",
      text: "Race this again (Alt+R)",
    });
    expect(repeatButtonLabel(false)).toEqual({ text: "Repeat test" });
  });
});

type KeyLike = Parameters<typeof shouldHandleRaceAgainKey>[0];

describe("shortcut", () => {
  const key = (init: Partial<KeyboardEvent> = {}): KeyLike => ({
    code: "KeyR",
    altKey: true,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    repeat: false,
    target: document.body,
    ...init,
  });
  const ctx = { offered: true, popupOpen: false, wordsInputFocused: false };

  it("Alt+R only (by code: Option+R types ® on macOS)", () => {
    expect(isRaceAgainShortcut(key())).toBe(true);
    expect(isRaceAgainShortcut(key({ ctrlKey: true }))).toBe(false);
    expect(isRaceAgainShortcut(key({ metaKey: true }))).toBe(false);
    expect(isRaceAgainShortcut(key({ shiftKey: true }))).toBe(false);
    expect(isRaceAgainShortcut(key({ altKey: false }))).toBe(false);
    expect(isRaceAgainShortcut(key({ code: "KeyT" }))).toBe(false);
    expect(isRaceAgainShortcut(key({ repeat: true }))).toBe(false);
  });

  it("only when offered, no popup open and not typing in a field", () => {
    expect(shouldHandleRaceAgainKey(key(), ctx)).toBe(true);
    expect(
      shouldHandleRaceAgainKey(
        key({ target: document.createElement("button") }),
        ctx,
      ),
    ).toBe(true);
    expect(shouldHandleRaceAgainKey(key(), { ...ctx, offered: false })).toBe(
      false,
    );
    expect(shouldHandleRaceAgainKey(key(), { ...ctx, popupOpen: true })).toBe(
      false,
    );
    expect(shouldHandleRaceAgainKey(key({ ctrlKey: true }), ctx)).toBe(false);
    expect(shouldHandleRaceAgainKey(key({ altKey: false }), ctx)).toBe(false);
    for (const tag of ["input", "textarea", "select"]) {
      const target = document.createElement(tag);
      expect(shouldHandleRaceAgainKey(key({ target }), ctx)).toBe(false);
      // the hidden words input is fine
      expect(
        shouldHandleRaceAgainKey(key({ target }), {
          ...ctx,
          wordsInputFocused: true,
        }),
      ).toBe(true);
    }
    const editable = document.createElement("div");
    editable.contentEditable = "true";
    Object.defineProperty(editable, "isContentEditable", { value: true });
    expect(shouldHandleRaceAgainKey(key({ target: editable }), ctx)).toBe(
      false,
    );
  });
});
