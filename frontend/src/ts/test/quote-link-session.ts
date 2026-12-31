/**
 * ?quote= link (raceAgain flag): the linked quote applies for this visit
 * only. The quote id is an in-memory override (states/test) and the settings
 * the link changes (mode, quote length and what they cascade to) are applied
 * without saving; their real values are registered as an overlay, so any
 * later save (another setting, a restart's lazy mode, presets, account sync)
 * writes the player's real settings. Nothing is written to storage: after a
 * reload the saved settings apply. A setting the player changes themselves
 * is theirs again (saved as usual); picking a quote ends the linked one.
 */
import type { Config as ConfigType } from "@monkeytype/schemas/configs";

import { setLinkConfigOverlay } from "../config/persistent";
import { setConfig } from "../config/setters";
import { Config } from "../config/store";
import { configEvent } from "../events/config";
import { getLinkedQuoteId, setLinkedQuoteId } from "../states/test";

type Key = keyof ConfigType;

/** restore order: quote length before mode (it sets quote mode), cascades last */
const RESTORE_ORDER: readonly Key[] = [
  "quoteLength",
  "mode",
  "numbers",
  "punctuation",
];

/** the player's real values of the settings the link changed */
let real: Map<Key, unknown> | null = null;
let applying = false;

const same = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

function overlay(): Partial<ConfigType> | undefined {
  if (real === null || real.size === 0) return undefined;
  return Object.fromEntries(real);
}

export function isQuoteLinkActive(): boolean {
  return getLinkedQuoteId() !== undefined;
}

/**
 * plays quote `id` for this visit: `apply` sets the settings with nosave;
 * whatever it changed keeps its real value for saving
 */
export function startQuoteLink(id: number, apply: () => void): void {
  const before = structuredClone({ ...Config }) as Record<Key, unknown>;
  applying = true;
  try {
    apply();
  } finally {
    applying = false;
  }
  const changed = new Map(real ?? []);
  for (const key of Object.keys(before) as Key[]) {
    if (changed.has(key)) continue;
    if (!same(before[key], Config[key])) changed.set(key, before[key]);
  }
  real = changed;
  setLinkConfigOverlay(overlay, () => endQuoteLink({ restore: true }));
  setLinkedQuoteId(id);
}

/**
 * ends the linked quote; `restore` puts the real settings back in memory
 * (unsaved: they are the saved ones), e.g. before the daily snapshots them
 */
export function endQuoteLink(options: { restore?: boolean } = {}): void {
  const snap = real;
  real = null;
  setLinkConfigOverlay(undefined);
  setLinkedQuoteId(undefined);
  if (options.restore !== true || snap === null) return;
  const keys = [...snap.keys()];
  const ordered = [
    ...RESTORE_ORDER.filter((k) => keys.includes(k)),
    ...keys.filter((k) => !RESTORE_ORDER.includes(k)),
  ];
  applying = true;
  try {
    for (const key of ordered) {
      const value = snap.get(key);
      if (same(Config[key], value)) continue;
      setConfig(key, structuredClone(value) as never, { nosave: true });
    }
  } finally {
    applying = false;
  }
}

configEvent.subscribe((event) => {
  if (real === null || applying) return;
  if (event.key === "fullConfigChange") {
    // preset, import, reset or account sync: the new config is applied whole
    endQuoteLink();
    return;
  }
  // nosave changes are another feature's temporary values, never saved
  if (event.nosave === true) return;
  const key = event.key as Key;
  if (!real.delete(key)) return;
  // a quote length pick keeps quote mode: save it as the player's choice
  // (the quote length save above still wrote the real mode)
  if (key === "quoteLength" && real.delete("mode")) {
    setConfig("mode", Config.mode);
  }
});

/** tests only */
export function __resetQuoteLinkSession(): void {
  real = null;
  applying = false;
  setLinkConfigOverlay(undefined);
  setLinkedQuoteId(undefined);
}
