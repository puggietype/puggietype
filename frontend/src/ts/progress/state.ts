// Progress levels: flag gate and the last gain for the result screen note.
// In memory only; what's kept on the device lives in puggie-stats.
import { createSignal } from "solid-js";

import { isFlagEnabled } from "../multiplayer/feature-flags";
import { statsEnabled } from "../stats/enabled";
import type { ProgressGain } from "./progress";

/** progressLevels and personalStats flags on, and not the kids flow */
export function progressEnabled(): boolean {
  return isFlagEnabled("progressLevels") && statsEnabled();
}

const [lastProgressGain, setLastProgressGain] =
  createSignal<ProgressGain | null>(null);

export { lastProgressGain, setLastProgressGain };
