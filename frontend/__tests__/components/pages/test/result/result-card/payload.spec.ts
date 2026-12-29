import { describe, expect, it } from "vitest";

import {
  buildResultCardPayload,
  cleanHandle,
  resultCardAlt,
  resultCardCaption,
  resultCardFilename,
  type ResultCardPayload,
  type ResultCardSource,
} from "../../../../../../src/ts/components/pages/test/result/result-card/payload";
import { Formatting } from "../../../../../../src/ts/utils/format";

const wpm = new Formatting({
  typingSpeedUnit: "wpm",
  alwaysShowDecimalPlaces: false,
});

// 28 Nov 2026, midday local time
const timestamp = new Date(2026, 10, 28, 12, 0).getTime();

function source(over: Partial<ResultCardSource> = {}): ResultCardSource {
  return {
    wpm: 72.4,
    rawWpm: 80.1,
    acc: 97.3,
    mode: "time",
    mode2: "30",
    punctuation: false,
    numbers: false,
    language: "english",
    timestamp,
    ...over,
  };
}

/** a full-ish result with fields that must never reach the card */
function withSecrets(over: Partial<ResultCardSource> = {}): ResultCardSource {
  return {
    ...source(over),
    customText: { text: ["secret", "typed", "words"] },
    name: "Snapshot Name",
    email: "jane@example.com",
    uid: "uid-123",
    keySpacing: [1, 2, 3],
    tags: ["tag-1"],
  } as unknown as ResultCardSource;
}

const ALLOWED = [
  "accuracy",
  "character",
  "date",
  "raw",
  "site",
  "speed",
  "testType",
  "unit",
];

describe("buildResultCardPayload", () => {
  it("time 30: only the allowed fields", () => {
    const p = buildResultCardPayload(withSecrets(), {
      character: "puggie",
      formatting: wpm,
      handle: undefined,
    });
    expect(Object.keys(p).sort()).toEqual(ALLOWED);
    expect(p).toEqual({
      character: "puggie",
      speed: "72",
      unit: "wpm",
      accuracy: "97%",
      raw: "80",
      testType: "time 30",
      date: "28 Nov 2026",
      site: "puggietype.com",
    });
    const all = JSON.stringify(p);
    for (const secret of [
      "secret",
      "typed",
      "Snapshot Name",
      "jane@example.com",
      "uid-123",
      "tag-1",
    ]) {
      expect(all).not.toContain(secret);
    }
  });

  it("words 25 with punctuation and numbers", () => {
    const p = buildResultCardPayload(
      withSecrets({
        mode: "words",
        mode2: "25",
        punctuation: true,
        numbers: true,
        acc: 100,
      }),
      { character: "chowie", formatting: wpm, handle: undefined },
    );
    expect(Object.keys(p).sort()).toEqual(ALLOWED);
    expect(p.testType).toBe("words 25 punctuation numbers");
    expect(p.accuracy).toBe("100%");
    expect(p.character).toBe("chowie");
  });

  it("names the language only when it isn't english", () => {
    const p = buildResultCardPayload(source({ language: "spanish" }), {
      character: "puggie",
      formatting: wpm,
      handle: undefined,
    });
    expect(p.testType).toBe("time 30 spanish");
  });

  it("uses the player's speed unit", () => {
    const cpm = new Formatting({
      typingSpeedUnit: "cpm",
      alwaysShowDecimalPlaces: false,
    });
    const p = buildResultCardPayload(source({ wpm: 72, rawWpm: 80 }), {
      character: "puggie",
      formatting: cpm,
      handle: undefined,
    });
    expect(p.unit).toBe("cpm");
    expect(p.speed).toBe("360");
    expect(p.raw).toBe("400");
  });

  it("adds a handle only when given one", () => {
    const p = buildResultCardPayload(source(), {
      character: "puggie",
      formatting: wpm,
      handle: "Brave Puggle 4821",
    });
    expect(Object.keys(p).sort()).toEqual([...ALLOWED, "handle"].sort());
    expect(p.handle).toBe("Brave Puggle 4821");
  });
});

describe("cleanHandle", () => {
  it("keeps generated names and drops link, mention and tag characters", () => {
    expect(cleanHandle("Brave Puggle 4821")).toBe("Brave Puggle 4821");
    expect(cleanHandle("@me #tag a.com?x=1")).toBe("me tag acomx1");
    expect(cleanHandle("  ")).toBeUndefined();
    expect(cleanHandle(undefined)).toBeUndefined();
  });
});

describe("caption, alt and filename", () => {
  const base = buildResultCardPayload(source(), {
    character: "puggie",
    formatting: wpm,
    handle: undefined,
  });

  it("caption: stats and the plain host only", () => {
    const caption = resultCardCaption(base);
    expect(caption).toBe("72 WPM • 97% acc • time 30 on puggietype.com");
    expect(caption).not.toMatch(/https?:|\?|@|#|utm|verified|official/i);
  });

  it("caption adds the handle only when it is on the card", () => {
    const caption = resultCardCaption({ ...base, handle: "Brave Puggle 4821" });
    expect(caption).toBe(
      "72 WPM • 97% acc • time 30 • Brave Puggle 4821 on puggietype.com",
    );
    expect(caption).not.toMatch(/https?:|\?|@|#|utm|verified|official/i);
  });

  it("alt states the figures", () => {
    expect(resultCardAlt(base)).toBe(
      "PuggieType result: 72 WPM, 97 percent accuracy, raw 80, time 30, 28 Nov 2026.",
    );
    expect(resultCardAlt({ ...base, handle: "Sleepy Pug 42" })).toBe(
      "PuggieType result: 72 WPM, 97 percent accuracy, raw 80, time 30, 28 Nov 2026, Sleepy Pug 42.",
    );
  });

  it("filename: puggietype-result-<timestamp>.png", () => {
    expect(resultCardFilename(new Date("2026-11-28T20:15:30.123Z"))).toBe(
      "puggietype-result-2026-11-28T20-15-30-123Z.png",
    );
    expect(resultCardFilename()).toMatch(
      /^puggietype-result-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z\.png$/,
    );
  });
});

describe("daily challenge card", () => {
  const daily = (bestToday: boolean): ResultCardPayload =>
    buildResultCardPayload(
      source({ mode: "quote", mode2: "1234", timestamp }),
      {
        character: "puggie",
        formatting: wpm,
        handle: undefined,
        daily: { day: "2026-12-29", bestToday },
      },
    );

  it("labels the UTC day and the best-today badge", () => {
    expect(daily(true).daily).toEqual({
      label: "Daily Challenge · Dec 29, 2026",
      bestToday: true,
    });
    expect(
      buildResultCardPayload(source(), {
        character: "puggie",
        formatting: wpm,
        handle: undefined,
      }).daily,
    ).toBeUndefined();
  });

  it("caption and alt", () => {
    expect(resultCardCaption(daily(true))).toBe(
      "Daily Challenge · Dec 29, 2026 • 72 WPM • 97% acc • best today on puggietype.com",
    );
    expect(
      resultCardCaption({ ...daily(false), handle: "Sleepy Pug 42" }),
    ).toBe(
      "Daily Challenge · Dec 29, 2026 • 72 WPM • 97% acc • Sleepy Pug 42 on puggietype.com",
    );
    expect(resultCardCaption(daily(true))).not.toMatch(
      /https?:|\?|@|#|utm|verified|official/i,
    );
    expect(resultCardAlt(daily(true))).toBe(
      "PuggieType result: Daily Challenge · Dec 29, 2026, 72 WPM, 97 percent accuracy, raw 80, quote, best today.",
    );
  });
});
