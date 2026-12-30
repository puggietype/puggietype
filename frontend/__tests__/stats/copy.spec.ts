import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { statsCopy } from "../../src/ts/stats/copy";

const FORBIDDEN = /\b(private|privacy-friendly|anonymous|secure)\b/i;
// the page never points players at kids mode or multiplayer
const PROMO = /\b(kids?|multiplayer|race)\b/i;

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "function") return [];
  if (value !== null && typeof value === "object") {
    return Object.values(value).flatMap(strings);
  }
  return [];
}

const pageDir = join(__dirname, "../../src/ts/components/pages/stats");
const sources = [
  ...readdirSync(pageDir).map((f) => join(pageDir, f)),
  join(__dirname, "../../src/ts/accounts/ui/StatsAccountBests.tsx"),
  join(__dirname, "../../src/ts/stats/storage.ts"),
  join(__dirname, "../../src/ts/stats/opt-in.ts"),
  join(
    __dirname,
    "../../src/ts/components/pages/settings/custom-setting/PersonalStats.tsx",
  ),
];

describe("stats copy", () => {
  it("has no forbidden claims or promotion", () => {
    const all = strings(statsCopy);
    expect(all.length).toBeGreaterThan(20);
    for (const s of all) {
      expect(s, s).not.toMatch(FORBIDDEN);
      expect(s, s).not.toMatch(PROMO);
    }
  });

  it("is lowercase apart from the reset dialog text", () => {
    for (const s of strings({
      ...statsCopy,
      reset: { ...statsCopy.reset, text: "" },
    })) {
      expect(s, s).toBe(s.toLowerCase());
    }
  });

  it("keeps the spec's exact reset text and empty state", () => {
    expect(statsCopy.reset.text).toBe(
      "Delete your stats saved on this device? This removes your test history, bests, daily challenge bests, weak keys, streak, level and badges. It can't be undone. Your keep stats on this device choice stays as it is.",
    );
    expect(statsCopy.optIn).toEqual({
      label: "keep stats on this device",
      off: "off",
      on: "on",
      offEmpty:
        "stats are off. turn on keep stats on this device and the tests you finish here are saved on your device.",
      offNotice:
        "stats are off. new tests aren't saved. your saved stats stay until you reset them.",
    });
    expect(statsCopy.empty).toBe(
      "no tests yet. finish a test and your stats show up here.",
    );
    expect(statsCopy.note).toBe(
      "saved on your device. only tests you finish here are counted.",
    );
  });

  it("weak keys copy stays neutral (no condition or ability wording)", () => {
    const weak = [
      statsCopy.weakKeys.title,
      statsCopy.weakKeys.none,
      statsCopy.weakKeys.basedOn(1234),
      statsCopy.weakKeys.missed(12),
    ];
    expect(weak).toEqual([
      "weak keys",
      "type a bit more to see your weak keys.",
      "based on 1,234 characters typed on this device.",
      "12% missed",
    ]);
    for (const s of weak) {
      expect(s, s).not.toMatch(
        /dyslexia|motor|impairment|struggle|disability|condition|diagnos/i,
      );
    }
  });

  it("page sources carry no forbidden words either", () => {
    for (const file of sources) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(FORBIDDEN);
    }
  });
});
