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
let leaveOverlay: (() => void) | undefined;
// ?quote= link: the real values of the settings the link applied for this
// visit only. Not a temporary config (hasTemporaryConfig is the daily's)
let linkOverlay: Overlay | undefined;
let endLink: (() => void) | undefined;

/**
 * the ?quote= link's overlay (see quote-link-session); undefined removes it.
 * `end` puts the real settings back in memory (see endLinkConfig)
 */
export function setLinkConfigOverlay(
  next: Overlay | undefined,
  end?: () => void,
): void {
  linkOverlay = next;
  endLink = next === undefined ? undefined : end;
}

/** ends a ?quote= link's settings, restoring the real ones (unsaved) */
export function endLinkConfig(): void {
  endLink?.();
}

/**
 * one overlay at a time; undefined removes it. `leave` ends the temporary
 * settings and puts the real ones back (see leaveTemporaryConfig)
 */
export function setPersistentConfigOverlay(
  next: Overlay | undefined,
  leave?: () => void,
): void {
  overlay = next;
  leaveOverlay = next === undefined ? undefined : leave;
}

/** temporary settings (the daily challenge) are applied right now */
export function hasTemporaryConfig(): boolean {
  return overlay?.() !== undefined;
}

/**
 * ends the temporary settings and restores the player's real ones, so a
 * change can be applied on top of them as if made outside (e.g. a funbox
 * toggle). Returns false if there was nothing to leave.
 */
export function leaveTemporaryConfig(): boolean {
  if (!hasTemporaryConfig() || leaveOverlay === undefined) return false;
  leaveOverlay();
  return !hasTemporaryConfig();
}

/**
 * the live Config with temporary values swapped for the player's real ones.
 * `live` keys (a setting the player is changing right now) keep the live
 * value. Returns Config itself when nothing is overridden.
 */
export function getPersistentConfig(
  live: readonly (keyof ConfigType)[] = [],
): ConfigType {
  const link = linkOverlay?.();
  const daily = overlay?.();
  if (link === undefined && daily === undefined) return Config;
  const real = { ...link, ...daily };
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
