// Daily challenge: in-app state on the test page (no route, no storage).
// Entering snapshots the player's settings in memory and applies the daily
// ones without saving them; leaving (button, another mode or setting, or
// leaving the test page) restores them. Retries replay the day's quote.
// While on, the snapshot is registered as the persistent config overlay, so
// saves, account sync, presets and export see the player's real settings.
import type { Config as ConfigType } from "@monkeytype/schemas/configs";
import { createSignal } from "solid-js";

import {
  endLinkConfig,
  setPersistentConfigOverlay,
} from "../config/persistent";
import { setConfig } from "../config/setters";
import { Config } from "../config/store";
import { configEvent } from "../events/config";
import { restartTestEvent } from "../events/test";
import { isFlagEnabled } from "../multiplayer/feature-flags";
import { dailyPool, DailyQuoteLike, pickDailyQuote, utcDay } from "./picker";

export const DAILY_SNAPSHOT_KEYS = [
  "mode",
  "language",
  "quoteLength",
  "difficulty",
  "punctuation",
  "numbers",
  "stopOnError",
  "lazyMode",
  "britishEnglish",
  "funbox",
  "confidenceMode",
  "blindMode",
  "freedomMode",
] as const;
type SnapshotKey = (typeof DAILY_SNAPSHOT_KEYS)[number];
type Snapshot = Pick<ConfigType, SnapshotKey>;

/** the daily's fixed settings; changing one of them leaves the daily */
export const DAILY_SETTINGS = {
  // first: the player's funboxes can block quote mode and other settings
  funbox: [],
  mode: "quote",
  language: "english",
  difficulty: "normal",
  stopOnError: "off",
  lazyMode: false,
  britishEnglish: false,
} as const satisfies Partial<ConfigType>;
type LockedKey = keyof typeof DAILY_SETTINGS;
const LOCKED_KEYS = Object.keys(DAILY_SETTINGS) as LockedKey[];
// picking a quote length also means "back to normal quotes"
const LEAVE_KEYS: readonly string[] = [...LOCKED_KEYS, "quoteLength"];

const [active, setActive] = createSignal(false);
const [day, setDay] = createSignal(utcDay(Date.now()));

let snapshot: Snapshot | null = null;
// snapshot keys the player changed during the daily; their choice stays
let changedByPlayer = new Set<SnapshotKey>();
let applying = false;
// a background full config change (account sync) is being applied
let rebasing = false;
// day of the quote in the current words, and of the started test
let loadedDay: string | null = null;
let startedDay: string | null = null;

/** reactive */
export function isDailyActive(): boolean {
  return active();
}

/** reactive: the UTC day being played (fixed until the player moves on) */
export function getDailyDay(): string {
  return day();
}

export function isDailyAvailable(): boolean {
  return isFlagEnabled("dailyChallenge");
}

const same = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

function set<K extends SnapshotKey>(key: K, value: ConfigType[K]): void {
  if (same(Config[key], value)) return;
  setConfig(key, value, { nosave: true });
}

/** starts the daily (no-op if already on or the flag is off) */
export function enterDaily(now = Date.now(), restart = true): boolean {
  if (!isDailyAvailable()) return false;
  setDay(utcDay(now));
  if (active()) {
    if (restart) restartTestEvent.dispatch();
    return true;
  }
  // a ?quote= link's settings are for this visit only: snapshot the real
  // ones, or leaving the daily would save the link's
  endLinkConfig();
  const snap = {} as Record<SnapshotKey, unknown>;
  for (const key of DAILY_SNAPSHOT_KEYS) {
    snap[key] = structuredClone(Config[key]);
  }
  snapshot = snap as Snapshot;
  changedByPlayer = new Set();
  applying = true;
  try {
    for (const key of LOCKED_KEYS) {
      set(key, structuredClone(DAILY_SETTINGS[key]) as ConfigType[LockedKey]);
    }
  } finally {
    applying = false;
  }
  setActive(true);
  if (restart) restartTestEvent.dispatch();
  return true;
}

/**
 * ends the daily and puts the snapshot back, except `keep` (a setting the
 * player just changed) and settings they changed during the daily. `mode`
 * (a mode the player picked) is applied after the snapshot, as if picked
 * outside the daily: settings that depend on the mode (punctuation, numbers,
 * funbox) are restored under the player's real mode first.
 */
export function leaveDaily(
  options: {
    restart?: boolean;
    keep?: readonly string[];
    mode?: ConfigType["mode"];
  } = {},
): void {
  if (!active()) return;
  const snap = snapshot;
  const keep = new Set<string>(options.keep ?? []);
  setActive(false);
  snapshot = null;
  loadedDay = null;
  startedDay = null;
  if (snap !== null) {
    // the player's own values; a restored setting may override them
    // (e.g. stop on error turns confidence mode off)
    const mine = [...changedByPlayer].map(
      (key) => [key, structuredClone(Config[key])] as const,
    );
    applying = true;
    try {
      for (const key of DAILY_SNAPSHOT_KEYS) {
        if (keep.has(key) || changedByPlayer.has(key)) continue;
        // a quote length pick keeps quote mode
        if (key === "mode" && keep.has("quoteLength")) continue;
        if (same(Config[key], snap[key])) continue;
        setConfig(key, structuredClone(snap[key]));
      }
      for (const [key, value] of mine) {
        if (!same(Config[key], value)) setConfig(key, value as never);
      }
      // quote mode is now the player's choice: save it, even if nothing
      // else was restored (it was only set temporarily by the daily)
      if (keep.has("quoteLength") && !same(Config.mode, snap.mode)) {
        setConfig("mode", Config.mode);
      }
    } finally {
      applying = false;
    }
  }
  // always set (and saved), even when it equals the live or saved mode
  if (options.mode !== undefined) setConfig("mode", options.mode);
  changedByPlayer = new Set();
  if (options.restart === true) restartTestEvent.dispatch();
}

/** after the UTC day rolled over: play the new day's quote */
export function playTodaysDaily(now = Date.now()): void {
  enterDaily(now);
}

const poolCache = new WeakMap<readonly DailyQuoteLike[], DailyQuoteLike[]>();

/**
 * the quote for the day being played, from the loaded English quotes.
 * Remembers the day so the result records against it.
 */
export function getDailyQuote<T extends DailyQuoteLike>(
  quotes: readonly T[],
): T | undefined {
  let pool = poolCache.get(quotes);
  if (pool === undefined) {
    pool = dailyPool(quotes);
    poolCache.set(quotes, pool);
  }
  const quote = pickDailyQuote(pool, day()) as T | undefined;
  loadedDay = quote === undefined ? null : day();
  return quote;
}

/** test start: the run counts for the day of its quote */
export function markDailyTestStart(): void {
  startedDay = active() ? loadedDay : null;
}

/** finish: the UTC day this run counts for, if it was a daily run */
export function takeDailyRunDay(ce: {
  mode: string;
  language: string;
}): string | undefined {
  const d = startedDay;
  startedDay = null;
  if (d === null || !active()) return undefined;
  if (ce.mode !== "quote" || ce.language !== "english") return undefined;
  return d;
}

/**
 * the player's real values of the settings the daily overrides: the
 * snapshot, minus settings they changed during the daily
 */
export function getDailyRealSettings(): Partial<ConfigType> | undefined {
  const snap = snapshot;
  if (!active() || snap === null) return undefined;
  const real: Record<string, unknown> = {};
  for (const key of DAILY_SNAPSHOT_KEYS) {
    if (!changedByPlayer.has(key)) real[key] = snap[key];
  }
  return real;
}

setPersistentConfigOverlay(getDailyRealSettings, () => leaveDaily());

/** a synced config was applied: it becomes the snapshot, the daily stays */
function rebase(): void {
  const snap = {} as Record<SnapshotKey, unknown>;
  for (const key of DAILY_SNAPSHOT_KEYS) {
    snap[key] = structuredClone(Config[key]);
  }
  snapshot = snap as Snapshot;
  changedByPlayer = new Set();
  let changed = false;
  applying = true;
  try {
    for (const key of LOCKED_KEYS) {
      if (same(Config[key], DAILY_SETTINGS[key])) continue;
      set(key, structuredClone(DAILY_SETTINGS[key]) as ConfigType[LockedKey]);
      changed = true;
    }
  } finally {
    applying = false;
  }
  if (changed) restartTestEvent.dispatch();
}

configEvent.subscribe((event) => {
  if (!active() || applying) return;
  if (event.key === "fullConfigChange") {
    if (event.background === true) {
      rebasing = true;
      return;
    }
    // preset or import: the new config (built on the player's real
    // settings, see getPersistentConfig) wins
    snapshot = null;
    leaveDaily();
    return;
  }
  if (event.key === "fullConfigChangeFinished") {
    if (rebasing) {
      rebasing = false;
      rebase();
    }
    return;
  }
  if (rebasing) return;
  const key = event.key;
  if (LEAVE_KEYS.includes(key)) {
    const target = (DAILY_SETTINGS as Record<string, unknown>)[key];
    // an explicit funbox pick (e.g. "none") is the player's choice too
    if (
      key === "quoteLength" ||
      (key === "funbox" && event.nosave !== true) ||
      !same(event.newValue, target)
    ) {
      leaveDaily({ keep: [key] });
      return;
    }
  }
  // only the player's own changes; nosave ones are another feature's
  // temporary values (e.g. arabic lazy mode) and are never saved
  if (
    event.nosave !== true &&
    (DAILY_SNAPSHOT_KEYS as readonly string[]).includes(key)
  ) {
    changedByPlayer.add(key as SnapshotKey);
  }
});

/** tests only */
export function __resetDailyController(): void {
  setActive(false);
  snapshot = null;
  changedByPlayer = new Set();
  rebasing = false;
  applying = false;
  loadedDay = null;
  startedDay = null;
}
