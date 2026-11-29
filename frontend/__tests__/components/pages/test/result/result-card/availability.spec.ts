import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({ flag: true, inRace: false }));
vi.mock("../../../../../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) => flag === "resultCards" && fake.flag,
}));
vi.mock(
  "../../../../../../src/ts/multiplayer/store",
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import("../../../../../../src/ts/multiplayer/store")
    >()),
    inRace: () => fake.inRace,
    onRaceResults: () => false,
  }),
);

// the list's heavy imports (test engine, theme controller) aren't under test
vi.mock("../../../../../../src/ts/test/test-logic", () => ({}));
vi.mock("../../../../../../src/ts/test/test-words", () => ({}));
vi.mock("../../../../../../src/ts/test/practise-words", () => ({}));
vi.mock("../../../../../../src/ts/test/words-history", () => ({}));
vi.mock("../../../../../../src/ts/test/screenshot", () => ({}));
vi.mock("../../../../../../src/ts/test/events/stats", () => ({}));

import type { CompletedResult } from "../../../../../../src/ts/states/test";

import commands from "../../../../../../src/ts/commandline/lists/result-screen";
import {
  resultCardAvailable,
  resultCardsEnabled,
} from "../../../../../../src/ts/components/pages/test/result/result-card/availability";
import { KIDS_FLOW_KEY } from "../../../../../../src/ts/multiplayer/leaderboards";
import { setGlarsesMode } from "../../../../../../src/ts/states/glarses-mode";
import {
  setIsTestInvalid,
  setLastResult,
  setResultVisible,
} from "../../../../../../src/ts/states/test";

const CARD_COMMANDS = [
  "openResultCard",
  "copyResultCard",
  "downloadResultCard",
];

function cardCommandsAvailable(): boolean[] {
  return CARD_COMMANDS.map((id) => {
    const command = commands.find((c) => c.id === id);
    if (command?.available === undefined) throw new Error(`missing ${id}`);
    return command.available() as boolean;
  });
}

describe("result card availability", () => {
  beforeEach(() => {
    fake.flag = true;
    fake.inRace = false;
    sessionStorage.removeItem(KIDS_FLOW_KEY);
    setGlarsesMode(false);
    setLastResult({ wpm: 72 } as unknown as CompletedResult);
    setResultVisible(true);
  });
  afterEach(() => {
    sessionStorage.removeItem(KIDS_FLOW_KEY);
    setGlarsesMode(false);
    setLastResult(null);
    setResultVisible(false);
    setIsTestInvalid(false);
  });

  it("is available after a finished solo test with the flag on", () => {
    expect(resultCardsEnabled()).toBe(true);
    expect(resultCardAvailable()).toBe(true);
    expect(cardCommandsAvailable()).toEqual([true, true, true]);
  });

  it("flag off: nothing (no modal mount, no button, no card commands)", () => {
    fake.flag = false;
    expect(resultCardsEnabled()).toBe(false);
    expect(resultCardAvailable()).toBe(false);
    expect(cardCommandsAvailable()).toEqual([false, false, false]);
  });

  it("kids flow: nothing (no modal mount, no button, no card commands)", () => {
    sessionStorage.setItem(KIDS_FLOW_KEY, "1");
    expect(resultCardsEnabled()).toBe(false);
    expect(resultCardAvailable()).toBe(false);
    expect(cardCommandsAvailable()).toEqual([false, false, false]);
  });

  it("kids flow keeps the page screenshot commands", () => {
    sessionStorage.setItem(KIDS_FLOW_KEY, "1");
    for (const id of ["copyScreenshot", "downloadScreenshot"]) {
      expect(commands.find((c) => c.id === id)?.available?.()).toBe(true);
    }
  });

  it("no finished result: unavailable", () => {
    setLastResult(null);
    expect(resultCardAvailable()).toBe(false);
    expect(cardCommandsAvailable()).toEqual([false, false, false]);
  });

  it("multiplayer race: unavailable", () => {
    fake.inRace = true;
    expect(resultCardAvailable()).toBe(false);
    expect(cardCommandsAvailable()).toEqual([false, false, false]);
  });

  it("invalid result: unavailable (no button, no card commands)", () => {
    setIsTestInvalid(true);
    expect(resultCardsEnabled()).toBe(true);
    expect(resultCardAvailable()).toBe(false);
    expect(cardCommandsAvailable()).toEqual([false, false, false]);
  });

  it("too-short result: unavailable (too short sets isTestInvalid)", () => {
    // test-logic marks too-short via setIsTestInvalid(true) + its own tooShort
    setIsTestInvalid(true);
    expect(resultCardAvailable()).toBe(false);
    expect(cardCommandsAvailable()).toEqual([false, false, false]);
  });

  it("Glarses mode: unavailable", () => {
    setGlarsesMode(true);
    expect(resultCardAvailable()).toBe(false);
  });
});
