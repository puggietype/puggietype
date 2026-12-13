import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ACCOUNTS_ONLY_PATHS } from "../vite-plugins/accounts-env";
import {
  INDEXABLE_APP_PATHS,
  NOINDEX_ROBOTS,
} from "../src/ts/constants/route-seo";

const read = (file: string): string =>
  readFileSync(path.resolve(__dirname, file), "utf-8");

/** static/_headers -> [path pattern, header lines] */
function headerRules(): [string, string[]][] {
  const rules: [string, string[]][] = [];
  for (const line of read("../static/_headers").split("\n")) {
    if (line.startsWith("/")) {
      rules.push([line.trim(), []]);
    } else if (/^\s+\S/.test(line) && rules.length > 0) {
      rules[rules.length - 1]?.[1].push(line.trim());
    }
  }
  return rules;
}

/** every X-Robots-Tag Pages would send for a path (rules are joined) */
function robotsHeaders(pathname: string): string[] {
  return headerRules()
    .filter(([pattern]) =>
      new RegExp(
        `^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`,
      ).test(pathname),
    )
    .flatMap(([, lines]) => lines)
    .filter((line) => line.toLowerCase().startsWith("x-robots-tag:"));
}

const utilityPaths = [
  "/verify",
  "/settings",
  "/login",
  "/account",
  "/account/action",
  "/account-settings",
  "/profile",
  "/profile/somebody",
  "/r/ABCDEFGH",
  "/friends",
  "/stats",
  "/email-handler",
];

const indexablePaths = [
  "/",
  "/race",
  "/leaderboards",
  "/guide/",
  "/guide/about",
  "/guide/editorial-policy",
  "/guide/wpm-accuracy",
  "/faq",
  "/creators",
  "/privacy",
  "/terms",
  "/contact",
];

const sitemapPaths = [
  ...read("../static/sitemap.xml").matchAll(
    /<loc>https:\/\/puggietype\.com(\/[^<]*)<\/loc>/g,
  ),
].map((m) => m[1] as string);

describe("robots noindex on utility routes", () => {
  it("sends X-Robots-Tag: noindex, follow on every utility route", () => {
    for (const p of utilityPaths) {
      expect(robotsHeaders(p), p).toEqual([`X-Robots-Tag: ${NOINDEX_ROBOTS}`]);
    }
  });

  it("covers every router path except the indexable ones", () => {
    const router = read("../src/ts/controllers/route-controller.ts");
    const paths = [...router.matchAll(/path: "(\/[^"]*)"/g)]
      .map((m) => (m[1] as string).replace(/\/:[^/]+/g, "/x"))
      // /about is a 301 to the static /guide/about
      .filter((p) => p !== "/about")
      .filter((p) => !INDEXABLE_APP_PATHS.includes(p));
    expect(paths.length).toBeGreaterThan(8);
    for (const p of [...paths, ...ACCOUNTS_ONLY_PATHS]) {
      expect(robotsHeaders(p), p).toEqual([`X-Robots-Tag: ${NOINDEX_ROBOTS}`]);
    }
  });

  it("leaves the public pages indexable", () => {
    for (const p of indexablePaths) {
      expect(robotsHeaders(p), p).toEqual([]);
    }
  });

  it("lists race and leaderboards in the sitemap, and no utility route", () => {
    expect(sitemapPaths).toContain("/race");
    expect(sitemapPaths).toContain("/leaderboards");
    for (const p of sitemapPaths) {
      expect(robotsHeaders(p), p).toEqual([]);
    }
    for (const p of utilityPaths) {
      expect(
        sitemapPaths.some((s) => s === p || s.startsWith(`${p}/`)),
        p,
      ).toBe(false);
    }
  });

  it("the email handler page carries the robots meta too", () => {
    expect(read("../src/email-handler.html")).toContain(
      '<meta name="robots" content="noindex, follow" />',
    );
  });
});
