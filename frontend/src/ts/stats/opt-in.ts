// Personal stats: the player's "keep stats on this device" choice. Off by
// default; the key is written only when the player presses the switch (never
// on read or boot). Recording needs it on (record.ts); turning it off stops
// new recording but keeps what's saved. "reset my stats" keeps this choice.
import { createSignal } from "solid-js";
import { z } from "zod";

import { statsEnabled } from "./enabled";
import { persistProgressBackfill } from "./storage";

export const STATS_OPT_IN_KEY = "puggie-stats-enabled";

const OptInSchema = z.boolean();

/** the stored choice, read fresh; missing or invalid -> off */
export function readStatsOptIn(): boolean {
  try {
    const raw = window.localStorage.getItem(STATS_OPT_IN_KEY);
    if (raw === null) return false;
    const parsed = OptInSchema.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data;
  } catch {
    return false;
  }
}

const [optIn, setOptIn] = createSignal(readStatsOptIn());

// another tab flipped the switch
window.addEventListener("storage", (e) => {
  if (e.key === STATS_OPT_IN_KEY || e.key === null) setOptIn(readStatsOptIn());
});

/** reactive: whether the player turned on keep stats on this device */
export function isStatsOptIn(): boolean {
  return optIn();
}

/** the switch (stats page and Settings); no-op unless statsEnabled() */
export function setStatsOptIn(on: boolean): void {
  if (!statsEnabled()) return;
  try {
    window.localStorage.setItem(STATS_OPT_IN_KEY, JSON.stringify(on));
  } catch (e) {
    console.error("personal stats: could not save the on/off choice", e);
  }
  setOptIn(on);
  // progress worked out from stats saved before it existed (no-op otherwise)
  if (on) persistProgressBackfill();
}
