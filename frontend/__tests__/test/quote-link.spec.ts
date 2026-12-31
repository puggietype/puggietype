import { describe, expect, it } from "vitest";

import {
  buildQuoteLink,
  parseQuoteParam,
  stripQuoteParam,
} from "../../src/ts/test/quote-link";

describe("parseQuoteParam", () => {
  it("a positive integer id, optional lang", () => {
    expect(parseQuoteParam("?quote=42")).toEqual({ id: 42 });
    expect(parseQuoteParam("?flags=none&quote=7")).toEqual({ id: 7 });
    expect(parseQuoteParam("?quote=7&lang=german")).toEqual({
      id: 7,
      lang: "german",
    });
  });

  it("ignores anything else", () => {
    for (const s of [
      "",
      "?quote=",
      "?quote=0",
      "?quote=-3",
      "?quote=+3",
      "?quote=03",
      "?quote=1.5",
      "?quote=1e3",
      "?quote=abc",
      "?quote=1234567890",
      "?quote=5&lang=../x",
      "?quote=5&lang=",
    ]) {
      expect(parseQuoteParam(s)).toBeUndefined();
    }
  });

  it("ignored next to another flow", () => {
    expect(parseQuoteParam("?quote=5&testSettings=abc")).toBeUndefined();
    expect(
      parseQuoteParam("?quote=5&challenge=oneHourWarrior"),
    ).toBeUndefined();
    expect(parseQuoteParam("?quote=5&room=ABCD")).toBeUndefined();
  });
});

describe("stripQuoteParam / buildQuoteLink", () => {
  it("removes quote and lang, keeps the rest", () => {
    expect(stripQuoteParam("https://x.test/?quote=5&flags=none#h")).toBe(
      "/?flags=none#h",
    );
    expect(stripQuoteParam("https://x.test/?quote=5&lang=german")).toBe("/");
    expect(stripQuoteParam("https://x.test/?flags=none")).toBeUndefined();
  });

  it("builds a link that parses back", () => {
    const link = buildQuoteLink("https://x.test", 12, "english");
    expect(link).toBe("https://x.test/?quote=12&lang=english");
    expect(parseQuoteParam(new URL(link).search)).toEqual({
      id: 12,
      lang: "english",
    });
  });
});
