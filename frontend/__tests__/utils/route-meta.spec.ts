import { beforeEach, describe, expect, it } from "vitest";
import { pageSeo, updateRouteMeta } from "../../src/ts/utils/route-meta";
import {
  HOME_SEO,
  INDEXABLE_APP_PATHS,
  PRERENDERED_ROUTES,
  isIndexableAppPath,
} from "../../src/ts/constants/route-seo";

const robots = (): string | null | undefined =>
  document.head.querySelector('meta[name="robots"]')?.getAttribute("content");
const meta = (selector: string): string | null | undefined =>
  document.head.querySelector(selector)?.getAttribute("content");

describe("route seo", () => {
  it("indexes only the home, race and leaderboards app paths", () => {
    expect([...INDEXABLE_APP_PATHS].sort()).toEqual(
      ["/", "/leaderboards", "/race"].sort(),
    );
    expect(isIndexableAppPath("/race/")).toBe(true);
    for (const path of [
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
      "/about",
      "/nope",
    ]) {
      expect(isIndexableAppPath(path), path).toBe(false);
    }
  });

  it("race and leaderboards pages have their own title", () => {
    expect(pageSeo("race")?.title).toBe(PRERENDERED_ROUTES[0]?.title);
    expect(pageSeo("leaderboards")).toBeDefined();
    expect(pageSeo("test")).toBeUndefined();
    expect(pageSeo("settings")).toBeUndefined();
  });
});

describe("updateRouteMeta", () => {
  beforeEach(() => {
    document.head.innerHTML = `<meta name="description" content="${HOME_SEO.description}"><meta property="og:title" content="${HOME_SEO.title}">`;
  });

  it("adds robots noindex, follow on utility routes", () => {
    for (const [page, path] of [
      ["settings", "/settings"],
      ["profile", "/profile/somebody"],
      ["race", "/r/ABCDEFGH"],
      ["test", "/verify"],
      ["stats", "/stats"],
      ["404", "/nope"],
    ]) {
      updateRouteMeta(page as string, path as string);
      expect(robots(), path).toBe("noindex, follow");
      expect(
        document.head.querySelectorAll('meta[name="robots"]'),
      ).toHaveLength(1);
    }
  });

  it("removes robots again on the indexable routes", () => {
    for (const [page, path] of [
      ["test", "/"],
      ["race", "/race"],
      ["leaderboards", "/leaderboards"],
    ]) {
      updateRouteMeta("settings", "/settings");
      expect(robots()).toBe("noindex, follow");
      updateRouteMeta(page as string, path as string);
      expect(robots(), path).toBeUndefined();
    }
  });

  it("also replaces the 404 page's noindex", () => {
    document.head.insertAdjacentHTML(
      "beforeend",
      '<meta name="robots" content="noindex">',
    );
    updateRouteMeta("test", "/");
    expect(robots()).toBeUndefined();
  });

  it("sets the page's description and share tags", () => {
    const race = PRERENDERED_ROUTES.find((r) => r.page === "race");
    updateRouteMeta("race", "/race");
    expect(meta('meta[name="description"]')).toBe(race?.description);
    expect(meta('meta[property="og:title"]')).toBe(race?.title);
    expect(meta('meta[property="og:description"]')).toBe(race?.description);
    expect(meta('meta[name="twitter:title"]')).toBe(race?.title);
    expect(meta('meta[name="twitter:description"]')).toBe(race?.description);
    expect(
      document.head.querySelectorAll('meta[name="description"]'),
    ).toHaveLength(1);

    updateRouteMeta("settings", "/settings");
    expect(meta('meta[name="description"]')).toBe(HOME_SEO.description);
    expect(meta('meta[property="og:title"]')).toBe(HOME_SEO.title);
  });

  it("points canonical and og:url at the path, as on a direct load", () => {
    const canonical = (): string | null | undefined =>
      document.head
        .querySelector('link[rel="canonical"]')
        ?.getAttribute("href");
    updateRouteMeta("race", "/r/ABC234");
    expect(canonical()).toBe("https://puggietype.com/r/ABC234");
    expect(meta('meta[property="og:url"]')).toBe(
      "https://puggietype.com/r/ABC234",
    );
    updateRouteMeta("race", "/race/");
    expect(canonical()).toBe("https://puggietype.com/race");
    expect(meta('meta[property="og:url"]')).toBe("https://puggietype.com/race");
    expect(
      document.head.querySelectorAll('link[rel="canonical"]'),
    ).toHaveLength(1);
    expect(
      document.head.querySelectorAll('meta[property="og:url"]'),
    ).toHaveLength(1);
  });
});
