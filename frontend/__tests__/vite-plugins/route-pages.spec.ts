import { describe, expect, it } from "vitest";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  compactIntro,
  routePages,
  toRoutePageHtml,
} from "../../vite-plugins/route-pages";
import { HOME_SEO, PRERENDERED_ROUTES } from "../../src/ts/constants/route-seo";

type Hooks = {
  configResolved: (c: unknown) => void;
  closeBundle: () => void;
};

const src = path.join(__dirname, "../../src");
const dist = path.join(__dirname, "../../dist");
const read = (file: string): string => readFileSync(file, "utf8");

/** src/index.html with its intro partial inlined, like the built page */
function indexHtml(): string {
  return read(path.join(src, "index.html")).replace(
    '<load src="html/site-intro.html" />',
    read(path.join(src, "html/site-intro.html")),
  );
}

function attr(html: string, pattern: RegExp): string[] {
  return [...html.matchAll(pattern)].map((m) => m[1] as string);
}

const moduleScripts = (html: string): string[] =>
  attr(html, /<script\b[^>]*\bsrc=["']?([^"'\s>]+)/gi);
const stylesheets = (html: string): string[] =>
  attr(html, /<link\b[^>]*\bhref=["']?([^"'\s>]+\.css)/gi);

describe("route intros", () => {
  for (const route of PRERENDERED_ROUTES) {
    const intro = read(path.join(src, route.intro));
    const text = compactIntro(intro)
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    it(`${route.path}: h2 heading under the page h1, tagged for its page, linking the guides`, () => {
      expect(intro).toMatch(/<section\s+id="siteIntro"\s+class="preload"/);
      expect(intro).toContain(`data-page="${route.page}"`);
      // the route page renders its own h1 (leaderboards), the intro sits below
      expect(intro).not.toMatch(/<h1\b/);
      expect(intro).toMatch(/<h2 id="siteIntroHeading">/);
      expect(intro).toContain('href="/guide/wpm-accuracy"');
      expect(intro).toContain('href="/guide/editorial-policy"');
      expect(intro).not.toMatch(/<style|<script/i);
    });

    it(`${route.path}: 300 to 500 words of copy`, () => {
      const words = text.split(" ").length;
      expect(words).toBeGreaterThanOrEqual(300);
      expect(words).toBeLessThanOrEqual(500);
    });
  }
});

describe("route seo constants", () => {
  it("home matches src/index.html", () => {
    const html = read(path.join(src, "index.html"));
    expect(html).toContain(`<title>${HOME_SEO.title}</title>`);
    expect(html).toContain(`content="${HOME_SEO.description}"`);
  });

  for (const route of PRERENDERED_ROUTES) {
    it(`${route.path}: title and description fit in search results`, () => {
      expect(route.title.length).toBeLessThanOrEqual(60);
      expect(route.title).toMatch(/ \| PuggieType$/);
      expect(route.description.length).toBeGreaterThan(70);
      expect(route.description.length).toBeLessThanOrEqual(155);
      expect(route.title).not.toBe(HOME_SEO.title);
      expect(route.description).not.toBe(HOME_SEO.description);
    });
  }
});

describe("toRoutePageHtml", () => {
  for (const route of PRERENDERED_ROUTES) {
    const html = indexHtml();
    const out = toRoutePageHtml(html, route, read(path.join(src, route.intro)));
    const url = `https://puggietype.com${route.path}`;

    it(`${route.path}: own title, description, share tags and canonical`, () => {
      expect(out).toContain(`<title>${route.title}</title>`);
      expect(out).toContain(
        `<meta name="description" content="${route.description}">`,
      );
      expect(out).toContain(
        `<meta property="og:title" content="${route.title}">`,
      );
      expect(out).toContain(
        `<meta property="og:description" content="${route.description}">`,
      );
      expect(out).toContain(`<meta property="og:url" content="${url}">`);
      expect(out).toContain(
        `<meta name="twitter:title" content="${route.title}">`,
      );
      expect(out).toContain(
        `<meta name="twitter:description" content="${route.description}">`,
      );
      expect(out).toContain(`<link rel="canonical" href="${url}">`);
      expect(out.match(/rel="canonical"/g)).toHaveLength(1);
      expect(out.match(/name="description"/g)).toHaveLength(1);
      expect(out).not.toContain(HOME_SEO.title);
      expect(out).not.toContain(`content="${HOME_SEO.description}"`);
      expect(out).not.toMatch(/name="robots"/);
    });

    it(`${route.path}: a WebPage JSON-LD block instead of the home WebSite`, () => {
      const blocks = [
        ...out.matchAll(
          /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
        ),
      ].map((m) => JSON.parse(m[1] ?? "") as Record<string, unknown>);
      expect(blocks).toHaveLength(1);
      expect(blocks[0]).toMatchObject({
        "@type": "WebPage",
        name: route.title,
        description: route.description,
        url,
      });
      expect(out).not.toContain('"@type": "WebSite",');
    });

    it(`${route.path}: swaps the home intro for its own, same app shell`, () => {
      expect(out).not.toContain("A free minimalist typing test</h1>");
      expect(out.match(/id="siteIntro"/g)).toHaveLength(1);
      expect(out).toContain(`data-page="${route.page}"`);
      expect(out).not.toMatch(/<h1\b/);
      // the intro styles, app shell and app bundle are untouched
      expect(out).toContain("#siteIntro.preload");
      expect(out).toContain('<load src="html/app-shell.html" />');
      expect(moduleScripts(out)).toEqual(moduleScripts(html));
      expect(moduleScripts(out)).toContain("ts/boot.ts");
      expect(out).toContain(
        '<meta name="google-adsense-account" content="ca-pub-8233445679738428" />',
      );
    });
  }

  it("handles minified html (unquoted attributes)", () => {
    const route = PRERENDERED_ROUTES[0] as (typeof PRERENDERED_ROUTES)[0];
    const out = toRoutePageHtml(
      '<html><head><title>Home</title><meta name=name content=x><meta name=description content=x><meta property=og:title content=x><meta property=og:description content=x><meta property=og:url content=https://puggietype.com/><link rel=canonical href=https://puggietype.com/><meta name=twitter:title content=x><meta name=twitter:description content=x><script type=application/ld+json>{"@type":"WebSite"}</script></head><body><div id=app></div><section id=siteIntro class=preload><h1>Home</h1></section><script type=module src=/js/app.js></script></body></html>',
      route,
      '<section id="siteIntro" data-page="race"><h1>Race</h1>\n  <p>x</p></section>',
    );
    expect(out).toContain(
      '<section id="siteIntro" data-page="race"><h1>Race</h1><p>x</p></section>',
    );
    expect(out).toContain(`<title>${route.title}</title>`);
    expect(out).toContain(
      `<link rel="canonical" href="https://puggietype.com${route.path}">`,
    );
    expect(out).toContain("<div id=app></div>");
    expect(out).toContain("<script type=module src=/js/app.js></script>");
    expect(out).not.toMatch(/content=x/);
    expect(out).not.toContain('"@type":"WebSite"}');
  });

  it("fails the build when index.html lacks a tag it replaces", () => {
    const route = PRERENDERED_ROUTES[0] as (typeof PRERENDERED_ROUTES)[0];
    expect(() => toRoutePageHtml("<html></html>", route, "")).toThrow(
      /no title/,
    );
  });
});

describe("route-pages plugin", () => {
  it("writes race.html and leaderboards.html next to index.html", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "rp-"));
    const out = path.join(dir, "dist");
    mkdirSync(out);
    mkdirSync(path.join(dir, "html"));
    writeFileSync(path.join(out, "index.html"), indexHtml());
    for (const route of PRERENDERED_ROUTES) {
      writeFileSync(
        path.join(dir, route.intro),
        read(path.join(src, route.intro)),
      );
    }
    const p = routePages() as unknown as Hooks;
    p.configResolved({ root: dir, build: { outDir: "dist" } });
    p.closeBundle();
    for (const route of PRERENDERED_ROUTES) {
      const file = path.join(out, `${route.path.slice(1)}.html`);
      expect(read(file)).toContain(`<title>${route.title}</title>`);
    }
  });

  it("does nothing without index.html", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "rp-"));
    const p = routePages() as unknown as Hooks;
    p.configResolved({ root: dir, build: { outDir: "." } });
    p.closeBundle();
    expect(existsSync(path.join(dir, "race.html"))).toBe(false);
  });
});

// checks a real build when there is one (pnpm build first)
describe.skipIf(!existsSync(path.join(dist, "race.html")))(
  "built route pages",
  () => {
    for (const route of PRERENDERED_ROUTES) {
      it(`dist${route.path}.html: own head tags, the same app bundle as /`, () => {
        const index = read(path.join(dist, "index.html"));
        const page = read(path.join(dist, `${route.path.slice(1)}.html`));
        const url = `https://puggietype.com${route.path}`;
        expect(page).toContain(`<title>${route.title}</title>`);
        expect(page).toContain(`content="${route.description}"`);
        expect(page).toContain(`<link rel="canonical" href="${url}">`);
        expect(page).toContain(`data-page="${route.page}"`);
        expect(moduleScripts(page).length).toBeGreaterThan(0);
        expect(moduleScripts(page)).toEqual(moduleScripts(index));
        expect(stylesheets(page)).toEqual(stylesheets(index));
        expect(page).not.toMatch(/<h1\b/);
      });
    }
  },
);
