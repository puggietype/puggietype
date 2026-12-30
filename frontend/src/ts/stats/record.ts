// Personal stats: test-logic hook. Turns a finished solo result and its
// event log into a stored result (no quote id, no text) plus key totals.
import type { CompletedEvent } from "@monkeytype/schemas/results";
import type { EventLog, InputEventNoMs } from "../test/events/types";
import { keyTotalsFromEvents } from "./derive";
import { statsEnabled } from "./enabled";
import { readStatsOptIn } from "./opt-in";
import { saveResult } from "./storage";
import { StatsResult, statsMode2 } from "./store";

type RecordInput = Pick<
  CompletedEvent,
  | "timestamp"
  | "mode"
  | "mode2"
  | "quoteLength"
  | "language"
  | "punctuation"
  | "numbers"
  | "wpm"
  | "rawWpm"
  | "acc"
  | "consistency"
  | "testDuration"
> &
  Partial<Pick<CompletedEvent, "funbox" | "bailedOut">>;

const clampPercent = (n: number): number => Math.min(100, Math.max(0, n));

export function toStatsResult(ce: RecordInput): StatsResult {
  return {
    t: ce.timestamp,
    mode: ce.mode,
    mode2: statsMode2(ce.mode, ce.mode2, ce.quoteLength),
    lang: ce.language,
    punc: ce.punctuation,
    num: ce.numbers,
    wpm: ce.wpm,
    raw: ce.rawWpm,
    acc: clampPercent(ce.acc),
    con: Number.isFinite(ce.consistency) ? clampPercent(ce.consistency) : null,
    dur: ce.testDuration,
  };
}

/**
 * never throws: a stats problem must not get in the way of the result.
 * `dailyDay` marks a daily challenge run for that UTC day. Returns whether
 * it was saved.
 */
export function recordStatsResult(
  ce: RecordInput,
  eventLog: Pick<EventLog, "events" | "context"> | undefined,
  dailyDay?: string,
): boolean {
  try {
    // flag on, not kids, and the player turned keep stats on this device on
    if (!statsEnabled() || !readStatsOptIn()) return false;
    const keys =
      eventLog === undefined
        ? {}
        : keyTotalsFromEvents(
            eventLog.events.filter(
              (e): e is InputEventNoMs => e.type === "input",
            ),
            eventLog.context.targetWords,
          );
    return saveResult(toStatsResult(ce), keys, dailyDay, {
      funbox: ce.funbox,
      bailedOut: ce.bailedOut,
    });
  } catch (e) {
    console.error("personal stats: could not record result", e);
    return false;
  }
}
