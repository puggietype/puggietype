/**
 * Client feature flags for staged rollouts. All default ON except
 * DEFAULT_OFF_FLAGS, which only an explicit list turns on. Overrides:
 *  - build time: VITE_FLAGS="opponentDogs" (only those) or "none" (all off)
 *  - per tab: ?flags=characterSelect (only those) or ?flags=none (kill
 *    switch); kept in sessionStorage for the rest of the tab. Any other
 *    ?flags= value (e.g. ?flags=default) clears the override.
 * In production builds ?flags= can't turn on URL_LOCKED_IN_PROD_FLAGS: only
 * VITE_FLAGS can. Dev builds (vite dev, e2e) still honour ?flags= for them.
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
] as const;
export type FeatureFlag = (typeof FEATURE_FLAGS)[number];

/**
 * off unless named in VITE_FLAGS or ?flags= (openRooms shipped Oct 18, 2026;
 * still needs the server flag). ghostRace went default-on Nov 2026; players
 * still opt in with the Settings toggle (off by default). resultCards went
 * default-on Nov 2026; ?flags=none, a ?flags= list without it and VITE_FLAGS
 * still turn it off. personalStats (/stats page, saved on the device) is
 * off until QA signs off.
 */
export const DEFAULT_OFF_FLAGS: readonly FeatureFlag[] = ["personalStats"];

/**
 * personalStats can only be enabled with VITE_FLAGS in production builds, so a
 * shared ?flags= link can't turn on storage the privacy policy doesn't cover
 * yet. A prod ?flags= list drops these; if that empties it, the tab falls back
 * to VITE_FLAGS / the default set (not "none").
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

/** prod: a ?flags= list without URL-locked flags; emptied -> no override */
function tabOverride(
  value: string | null,
  isProduction: boolean,
): FeatureFlag[] | undefined {
  const list = parseOverride(value);
  if (!isProduction || list === undefined || list.length === 0) return list;
  const allowed = list.filter((f) => !URL_LOCKED_IN_PROD_FLAGS.includes(f));
  return allowed.length > 0 ? allowed : undefined;
}

/**
 * The enabled flags: the tab's ?flags= override (persisted to `storage`),
 * else the build-time list, else all but DEFAULT_OFF_FLAGS. In production
 * (`isProduction`) the override never turns on URL_LOCKED_IN_PROD_FLAGS.
 */
export function resolveFlags(
  search: string,
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  buildFlags: string | undefined,
  isProduction = false,
): Set<FeatureFlag> {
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
    tabOverride(storage.getItem(FLAGS_SESSION_KEY), isProduction) ??
      parseOverride(buildFlags) ??
      FEATURE_FLAGS.filter((f) => !DEFAULT_OFF_FLAGS.includes(f)),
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
