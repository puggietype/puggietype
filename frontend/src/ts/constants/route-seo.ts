/**
 * Search metadata for the app routes that are indexed. Shared by the build
 * (vite-plugins/route-pages.ts writes dist/race.html and
 * dist/leaderboards.html from index.html) and the page controller, which
 * updates the same tags on client-side navigation.
 */

export type RouteSeo = {
  title: string;
  description: string;
};

/** Must match the title and description in src/index.html (tested). */
export const HOME_SEO: RouteSeo = {
  title: "Free minimalist typing test, no account needed | PuggieType",
  description:
    "A free, minimalist typing test with no account needed. Check your WPM and accuracy, try a 15- or 60-second test, or race a friend. Open-source typing test, with a pug.",
};

export type PrerenderedRoute = RouteSeo & {
  path: "/race" | "/leaderboards";
  /** page id that shows this route, and its intro */
  page: "race" | "leaderboards";
  /** intro partial (relative to src/), swapped in for html/site-intro.html */
  intro: string;
};

/** App routes served from their own built html file instead of index.html. */
export const PRERENDERED_ROUTES: readonly PrerenderedRoute[] = [
  {
    path: "/race",
    page: "race",
    intro: "html/race-intro.html",
    title: "Typing races with friends or Quick Match | PuggieType",
    description:
      "Race other people in the same typing test, live. Make a private room and share the link, join an Open Room, or use Quick Match. No account needed.",
  },
  {
    path: "/leaderboards",
    page: "leaderboards",
    intro: "html/leaderboards-intro.html",
    title: "Typing test leaderboards, daily to all-time | PuggieType",
    description:
      "Solo typing test leaderboards for timed and word tests, by language, with daily, weekly, monthly and all-time boards, and how scores are checked.",
  },
];

/** App paths that search engines may index. Every other app path is noindex. */
export const INDEXABLE_APP_PATHS: readonly string[] = [
  "/",
  ...PRERENDERED_ROUTES.map((route) => route.path),
];

/** Robots value for app routes that shouldn't be indexed (account, stats, invites). */
export const NOINDEX_ROBOTS = "noindex, follow";

function normalizePath(pathname: string): string {
  const path = pathname.replace(/\/+$/, "");
  return path === "" ? "/" : path;
}

export function isIndexableAppPath(pathname: string): boolean {
  return INDEXABLE_APP_PATHS.includes(normalizePath(pathname));
}

/** Title and description for an app path: its own for prerendered routes, else the home page's. */
export function routeSeo(pathname: string): RouteSeo {
  const path = normalizePath(pathname);
  return PRERENDERED_ROUTES.find((route) => route.path === path) ?? HOME_SEO;
}
