/**
 * "Race this again" (raceAgain flag): rerun the same text from the result
 * screen and compare with the previous attempt on that text. Attempts live in
 * this module only (per tab, never persisted: no storage of any kind).
 */
import * as Numbers from "@monkeytype/util/numbers";
import { createSignal } from "solid-js";

export const RACE_AGAIN_MODES = ["quote", "words", "time"] as const;
export type RaceAgainMode = (typeof RACE_AGAIN_MODES)[number];

export function isRaceAgainMode(mode: string): mode is RaceAgainMode {
  return (RACE_AGAIN_MODES as readonly string[]).includes(mode);
}

export const RACE_AGAIN_LABEL = "Race this again";
/** the comparison panel's heading (not the button's label) */
export const RACE_AGAIN_COMPARISON_TITLE = "vs your last try on this text";
export const RACE_AGAIN_SHORTCUT = "Alt+R";
export const REPEAT_TEST_LABEL = "Repeat test";

/** the repeat button's text: "Race this again" when offered, else "Repeat test" */
export function repeatButtonLabel(offered: boolean): {
  label?: string;
  text: string;
} {
  return offered
    ? {
        label: RACE_AGAIN_LABEL,
        text: `${RACE_AGAIN_LABEL} (${RACE_AGAIN_SHORTCUT})`,
      }
    : { text: REPEAT_TEST_LABEL };
}

/**
 * offered for solo quote/words/time results (not zen/custom, not races, not
 * the daily challenge: its banner has its own try again)
 */
export function raceAgainOffered(opts: {
  flag: boolean;
  mode: string;
  inMultiplayer: boolean;
  daily?: boolean;
}): boolean {
  return (
    opts.flag &&
    !opts.inMultiplayer &&
    opts.daily !== true &&
    isRaceAgainMode(opts.mode)
  );
}

export type TextKeyInput = {
  mode: string;
  mode2: string;
  language: string;
  punctuation: boolean;
  numbers: boolean;
  funbox: readonly string[];
  /** quote mode: the quote shown */
  quote?: { id: number; language: string; hasBritishText: boolean } | null;
  britishEnglish: boolean;
  /** words/time: the words generated when the test started */
  words: readonly string[];
};

const SEP = "|";
// unit separator: can't appear in a word list
const WORD_SEP = "\u001f";

/**
 * Identifies the text typed. Quote: language + id (+ British spelling when the
 * quote has a British version, + funbox since some funboxes rewrite words;
 * punctuation/numbers don't touch quotes). Words/time: mode + length +
 * language + punctuation + numbers + funbox + the words generated at the start
 * (a repeat replays exactly these; words typed past them may differ).
 */
export function buildTextKey(input: TextKeyInput): string | undefined {
  if (!isRaceAgainMode(input.mode)) return undefined;
  const funbox = [...input.funbox].sort().join(",");
  if (input.mode === "quote") {
    const q = input.quote;
    if (q === undefined || q === null || !Number.isInteger(q.id)) {
      return undefined;
    }
    const british = q.hasBritishText && input.britishEnglish ? "gb" : "";
    return ["quote", q.language, q.id, british, funbox].join(SEP);
  }
  if (input.words.length === 0) return undefined;
  return [
    input.mode,
    input.mode2,
    input.language,
    input.punctuation ? "p" : "",
    input.numbers ? "n" : "",
    funbox,
    input.words.join(WORD_SEP),
  ].join(SEP);
}

export type Attempt = { wpm: number; acc: number; timestamp: number };
export type AttemptComparison = { previous: Attempt; current: Attempt };

export const ATTEMPT_CAP = 50;

/** most recent attempt per text, oldest text dropped past `cap` */
export function createAttemptStore(cap = ATTEMPT_CAP): {
  lookup: (key: string) => Attempt | undefined;
  record: (key: string, attempt: Attempt) => void;
  size: () => number;
  clear: () => void;
} {
  const map = new Map<string, Attempt>();
  return {
    lookup: (key) => map.get(key),
    record: (key, attempt) => {
      // re-insert so the map's order is least recently played first
      map.delete(key);
      map.set(key, attempt);
      while (map.size > cap) {
        const oldest = map.keys().next().value;
        if (oldest === undefined) break;
        map.delete(oldest);
      }
    },
    size: () => map.size,
    clear: () => map.clear(),
  };
}

/** the previous attempt (if a different run), then `current` becomes the latest */
export function compareAndRecord(
  store: ReturnType<typeof createAttemptStore>,
  key: string,
  current: Attempt,
): AttemptComparison | undefined {
  const previous = store.lookup(key);
  store.record(key, current);
  if (previous === undefined || previous.timestamp === current.timestamp) {
    return undefined;
  }
  return { previous, current };
}

const MINUS = "\u2212";

function round(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/**
 * a value as the main result screen shows it (utils/format.ts): 2 decimals
 * via roundTo2 when decimal places are on, else the given rounding
 */
function shownNumber(
  value: number,
  decimals: number,
  rounding: (v: number) => number = Math.round,
): number {
  return decimals > 0 ? Numbers.roundTo2(value) : rounding(value);
}

/** accuracy as ResultMainStats shows it: exact 100 is "100", else floored */
function shownAcc(acc: number, decimals: number): number {
  return acc === 100 ? 100 : shownNumber(acc, decimals, Math.floor);
}

/** "+4", "−1.5", "same" (from the shown, rounded values) */
export function formatDelta(
  current: number,
  previous: number,
  decimals = 0,
): string {
  const diff = round(
    round(current, decimals) - round(previous, decimals),
    decimals,
  );
  if (diff === 0) return "same";
  const abs = Math.abs(diff).toFixed(decimals);
  return diff > 0 ? `+${abs}` : `${MINUS}${abs}`;
}

export type SpeedUnit = {
  /** e.g. "wpm" (lowercase like the result labels) */
  label: string;
  fromWpm: (wpm: number) => number;
  decimals: number;
};

export const WPM_UNIT: SpeedUnit = {
  label: "wpm",
  fromWpm: (wpm) => wpm,
  decimals: 0,
};

export type DeltaDir = "up" | "down" | "same";
export type DeltaView = {
  dir: DeltaDir;
  /** shown: "+17 wpm", "−4 wpm", "same speed", "+3 pts acc", "−1 pt acc" */
  text: string;
  /** screen readers: "speed up 17 wpm", "accuracy down 1 point" */
  spoken: string;
};
export type ComparisonView = {
  previous: { speed: string; acc: string };
  current: { speed: string; acc: string };
  /** speed unit label, e.g. "wpm" */
  unit: string;
  speed: DeltaView;
  acc: DeltaView;
};

function deltaDir(delta: string): DeltaDir {
  if (delta === "same") return "same";
  return delta.startsWith("+") ? "up" : "down";
}

/**
 * the comparison panel: both attempts and the change, computed from the
 * values exactly as the main result screen shows them (speed rounded, acc
 * floored; 2 decimals for both when alwaysShowDecimalPlaces is on)
 */
export function formatComparison(
  c: AttemptComparison,
  unit: SpeedUnit = WPM_UNIT,
): ComparisonView {
  const d = unit.decimals;
  const prevSpeed = shownNumber(unit.fromWpm(c.previous.wpm), d);
  const curSpeed = shownNumber(unit.fromWpm(c.current.wpm), d);
  const prevAcc = shownAcc(c.previous.acc, d);
  const curAcc = shownAcc(c.current.acc, d);
  const speedDelta = formatDelta(curSpeed, prevSpeed, d);
  const accDelta = formatDelta(curAcc, prevAcc, d);
  const speedDir = deltaDir(speedDelta);
  const accDir = deltaDir(accDelta);
  const speedAbs = speedDelta.slice(1);
  const accAbs = accDelta.slice(1);
  const pts = accAbs === "1" ? "pt" : "pts";
  const points = accAbs === "1" ? "point" : "points";
  const shown = (v: number): string => v.toFixed(d);
  // like the main screen: exact 100% never gets decimals
  const accText = (v: number): string => `${v === 100 ? "100" : shown(v)}%`;
  return {
    previous: { speed: shown(prevSpeed), acc: accText(prevAcc) },
    current: { speed: shown(curSpeed), acc: accText(curAcc) },
    unit: unit.label,
    speed: {
      dir: speedDir,
      text: speedDir === "same" ? "same speed" : `${speedDelta} ${unit.label}`,
      spoken:
        speedDir === "same"
          ? "same speed"
          : `speed ${speedDir} ${speedAbs} ${unit.label}`,
    },
    acc: {
      dir: accDir,
      text: accDir === "same" ? "same acc" : `${accDelta} ${pts} acc`,
      spoken:
        accDir === "same"
          ? "same accuracy"
          : `accuracy ${accDir} ${accAbs} ${points}`,
    },
  };
}

/** Alt+R (Option+R) only: no Ctrl/Meta/Shift, no repeat */
export function isRaceAgainShortcut(
  e: Pick<
    KeyboardEvent,
    "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "repeat"
  >,
): boolean {
  return (
    e.code === "KeyR" &&
    e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.shiftKey &&
    !e.repeat
  );
}

/** the target can take typing (input, textarea, select, contenteditable) */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (target === null || typeof target !== "object") return false;
  const el = target as HTMLElement;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return "isContentEditable" in el && el.isContentEditable;
}

/**
 * the result-screen Alt+R handler should run: the button is offered, no
 * popup/modal/command line is open and focus isn't in a text field (the
 * hidden words input is fine: it isn't typed into on the result screen)
 */
export function shouldHandleRaceAgainKey(
  e: Parameters<typeof isRaceAgainShortcut>[0] & { target: EventTarget | null },
  ctx: { offered: boolean; popupOpen: boolean; wordsInputFocused: boolean },
): boolean {
  if (!ctx.offered || ctx.popupOpen) return false;
  if (!isRaceAgainShortcut(e)) return false;
  return ctx.wordsInputFocused || !isEditableTarget(e.target);
}

/**
 * the result's speed unit for the comparison; decimals match the main
 * result screen: 2 only with alwaysShowDecimalPlaces (any unit), else 0
 */
export function speedUnitFor(
  unit: string,
  fromWpm: (wpm: number) => number,
  showDecimalPlaces = false,
): SpeedUnit {
  return {
    label: unit.toLowerCase(),
    fromWpm,
    decimals: showDecimalPlaces ? 2 : 0,
  };
}

// ---- per-tab state -------------------------------------------------------

const store = createAttemptStore();
let pendingKey: string | undefined;

/** test-logic init: the key of the text about to be typed */
export function setPendingTextKey(key: string | undefined): void {
  pendingKey = key;
}

const [comparison, setComparison] = createSignal<
  (AttemptComparison & { t: number }) | undefined
>();
/** the comparison for the result with timestamp `t` */
export const lastRaceAgainComparison = comparison;

/**
 * test-logic finish: compare with and record over the previous attempt on
 * this text. `eligible` false (bailed out, failed, daily, flag off) records
 * nothing and clears the panel.
 */
export function recordRaceAgainAttempt(
  eligible: boolean,
  attempt: Attempt,
): void {
  const key = pendingKey;
  pendingKey = undefined;
  if (!eligible || key === undefined) {
    setComparison(undefined);
    return;
  }
  const c = compareAndRecord(store, key, attempt);
  setComparison(c === undefined ? undefined : { ...c, t: attempt.timestamp });
}

/** tests only */
export function __resetRaceAgain(): void {
  store.clear();
  pendingKey = undefined;
  setComparison(undefined);
}
