// The player's real settings. Features that apply temporary settings in
// memory (the daily challenge) register an overlay with the real values of
// the keys they override. Everything that saves, syncs, exports or builds a
// new config on top of the current one reads getPersistentConfig(); live
// gameplay keeps reading Config. No app imports besides the store, so any
// config module can use it without cycles.
import type { Config as ConfigType } from "@monkeytype/schemas/configs";

import { Config } from "./store";

type Overlay = () => Partial<ConfigType> | undefined;

let overlay: Overlay | undefined;

/** one overlay at a time; undefined removes it */
export function setPersistentConfigOverlay(next: Overlay | undefined): void {
  overlay = next;
}

/**
 * the live Config with temporary values swapped for the player's real ones.
 * `live` keys (a setting the player is changing right now) keep the live
 * value. Returns Config itself when nothing is overridden.
 */
export function getPersistentConfig(
  live: readonly (keyof ConfigType)[] = [],
): ConfigType {
  const real = overlay?.();
  if (real === undefined) return Config;
  const keys = Object.keys(real).filter(
    (key) => !live.includes(key as keyof ConfigType),
  );
  if (keys.length === 0) return Config;
  const result: Record<string, unknown> = { ...Config };
  for (const key of keys) {
    result[key] = structuredClone((real as Record<string, unknown>)[key]);
  }
  return result as ConfigType;
}

/** "Export settings JSON": the player's real settings */
export function exportConfigJson(): string {
  return JSON.stringify(getPersistentConfig());
}
