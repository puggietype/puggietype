/**
 * Client feature flags for staged rollouts. All default ON except
 * DEFAULT_OFF_FLAGS, which only an explicit list turns on. Overrides:
 *  - build time: VITE_FLAGS="opponentDogs" (only those) or "none" (all off)
 *  - per tab: ?flags=characterSelect (only those) or ?flags=none (kill
 *    switch); kept in sessionStorage for the rest of the tab. Any other
 *    ?flags= value (e.g. ?flags=default) clears the override.
 * In production builds ?flags= can't turn on a URL_LOCKED_IN_PROD_FLAGS flag
 * that is also in DEFAULT_OFF_FLAGS (only VITE_FLAGS can). Once such a flag is
 * on by default the lock has nothing to guard, so it is inert. Dev builds
 * (vite dev, e2e) always honour ?flags=.
 */
export const FEATURE_FLAGS = [
  "characterSelect",
  "opponentDogs",
  "openRooms",
  "quickMatch",
  "report",
  "quickChat",
  "ghostRace",
  "resultCards",
  "personalStats",
  "privateNicknames",
  "dailyChallenge",
  "progressLevels",
  "privateRooms16",
  "seasonalAccessories",
  "raceAgain",
] as const;
export type FeatureFlag = (typeof FEATURE_FLAGS)[number];

/**
 * off unless named in VITE_FLAGS or ?flags= (openRooms shipped Oct 18, 2026;
 * still needs the server flag). ghostRace went default-on Nov 2026; players
 * still opt in with the Settings toggle (off by default). resultCards went
 * default-on Nov 2026; ?flags=none, a ?flags= list without it and VITE_FLAGS
 * still turn it off. personalStats went default-on Dec 2026 (privacy policy
 * section live first); nothing is saved until the player turns on "keep stats
 * on this device", and ?flags=none or a list without it turns the page off.
 * dailyChallenge is default-on (Dec 2026); ?flags=none, a ?flags= list
 * without it and VITE_FLAGS turn it off. progressLevels is default-on (Dec
 * 2026) and also needs personalStats; ?flags=none, a ?flags= list without it
 * and VITE_FLAGS turn it off. privateRooms16 is default-on (Dec 2026) and
 * also needs the server flag; ?flags=none or a list without it keeps 8-player
 * copy everywhere. seasonalAccessories is default-on (Dec 2026) and only
 * shows while a season is active (winter: Dec 1 - Jan 31); remote dogs also
 * need the server flag; ?flags=none or a list without it hides every
 * accessory (the saved pick in puggie-accessory is kept). raceAgain is
 * default-on (Dec 2026): "Race this again" on a solo quote/words/time result
 * plus a previous-attempt comparison kept in memory only (no storage);
 * ?flags=none or a list without it keeps the old "Repeat test" result screen.
 */
export const DEFAULT_OFF_FLAGS: readonly FeatureFlag[] = [];

/**
 * Flags a production ?flags= list can't switch on while they are default-off
 * (so a shared link can't enable storage the policy doesn't cover). Only
 * matters for a flag that is in DEFAULT_OFF_FLAGS: a default-on flag needs no
 * lock. A prod list drops the locked flags; if that empties it, the tab falls
 * back to VITE_FLAGS / the default set (not "none").
 */
export const URL_LOCKED_IN_PROD_FLAGS: readonly FeatureFlag[] = [
  "personalStats",
];

export const FLAGS_SESSION_KEY = "puggie-flags";

export function parseFlagList(value: string | null | undefined): FeatureFlag[] {
  if (value === null || value === undefined) return [];
  return value
    .split(",")
    .map((f) => f.trim())
    .filter((f): f is FeatureFlag =>
      (FEATURE_FLAGS as readonly string[]).includes(f),
    );
}

const NONE = "none";

/** "none" -> [], a flag list -> those flags, unset/unknown -> undefined */
function parseOverride(
  value: string | null | undefined,
): FeatureFlag[] | undefined {
  if (value === null || value === undefined) return undefined;
  if (value.trim() === NONE) return [];
  const list = parseFlagList(value);
  return list.length > 0 ? list : undefined;
}

/** prod: a ?flags= list without locked, default-off flags; emptied -> no override */
function tabOverride(
  value: string | null,
  isProduction: boolean,
  locked: readonly FeatureFlag[],
): FeatureFlag[] | undefined {
  const list = parseOverride(value);
  if (!isProduction || list === undefined || list.length === 0) return list;
  const allowed = list.filter((f) => !locked.includes(f));
  return allowed.length > 0 ? allowed : undefined;
}

/**
 * The enabled flags: the tab's ?flags= override (persisted to `storage`),
 * else the build-time list, else all but `defaultOff`. In production
 * (`isProduction`) the override never turns on a `defaultOff` flag that is in
 * `urlLocked`.
 */
export function resolveFlags(
  search: string,
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  buildFlags: string | undefined,
  isProduction = false,
  defaultOff: readonly FeatureFlag[] = DEFAULT_OFF_FLAGS,
  urlLocked: readonly FeatureFlag[] = URL_LOCKED_IN_PROD_FLAGS,
): Set<FeatureFlag> {
  const locked = urlLocked.filter((f) => defaultOff.includes(f));
  const param = new URLSearchParams(search).get("flags");
  if (param !== null) {
    const list = parseOverride(param);
    if (list === undefined) {
      storage.removeItem(FLAGS_SESSION_KEY);
    } else {
      storage.setItem(
        FLAGS_SESSION_KEY,
        list.length > 0 ? list.join(",") : NONE,
      );
    }
  }
  return new Set(
    tabOverride(storage.getItem(FLAGS_SESSION_KEY), isProduction, locked) ??
      parseOverride(buildFlags) ??
      FEATURE_FLAGS.filter((f) => !defaultOff.includes(f)),
  );
}

// read once at startup, before client-side navigation drops the query string
const enabled = resolveFlags(
  window.location.search,
  sessionStorage,
  import.meta.env["VITE_FLAGS"] as string | undefined,
  import.meta.env.PROD,
);

export function isFlagEnabled(flag: FeatureFlag): boolean {
  return enabled.has(flag);
}
