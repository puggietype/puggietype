import { Plugin } from "vite";
import path from "node:path";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  PRERENDERED_ROUTES,
  type PrerenderedRoute,
} from "../src/ts/constants/route-seo";
import { canonicalUrl } from "../src/ts/utils/site-url";

/**
 * Writes dist/race.html and dist/leaderboards.html: copies of the final
 * index.html (same scripts, styles and app shell, so the app boots and routes
 * exactly as from /) with the route's own title, description, Open Graph and
 * Twitter tags, canonical url, JSON-LD, and crawlable intro in place of the
 * home page's. Pages serves them at /race and /leaderboards (no rewrite to / in
 * static/_redirects for those paths).
 *
 * Must run after the plugins that rewrite index.html and before pages-headers
 * (which hashes inline scripts of every top-level html file).
 */
export function routePages(): Plugin {
  let outDir = path.resolve("./dist");
  let srcDir = path.resolve("./src");
  return {
    name: "route-pages",
    apply: "build",
    enforce: "post",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
      srcDir = config.root;
    },
    closeBundle() {
      const index = path.join(outDir, "index.html");
      if (!existsSync(index)) return;
      const html = readFileSync(index, "utf8");
      for (const route of PRERENDERED_ROUTES) {
        const intro = readFileSync(path.join(srcDir, route.intro), "utf8");
        writeFileSync(
          path.join(outDir, `${route.path.slice(1)}.html`),
          toRoutePageHtml(html, route, intro),
        );
      }
    },
  };
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

function replaceOnce(
  html: string,
  pattern: RegExp,
  replacement: string,
  what: string,
): string {
  if (!pattern.test(html)) {
    throw new Error(`route-pages: no ${what} in index.html`);
  }
  return html.replace(pattern, () => replacement);
}

function metaPattern(attribute: "name" | "property", key: string): RegExp {
  return new RegExp(
    `<meta\\b[^>]*\\b${attribute}=["']?${key.replace(/[.:]/g, "\\$&")}(?=["'\\s>])[^>]*>`,
    "i",
  );
}

/** Partial html -> one line, without comments, ready to drop into the page. */
export function compactIntro(intro: string): string {
  return intro
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s+/g, " ")
    .replace(/>\s+</g, "><")
    .trim();
}

/** index.html -> the route's page: its own head tags and intro. */
export function toRoutePageHtml(
  html: string,
  route: PrerenderedRoute,
  intro: string,
): string {
  const title = escapeAttribute(route.title);
  const description = escapeAttribute(route.description);
  const url = canonicalUrl(route.path);

  let out = replaceOnce(
    html,
    /<title>[^<]*<\/title>/i,
    `<title>${title}</title>`,
    "title",
  );
  const metas: [attribute: "name" | "property", key: string, value: string][] =
    [
      ["name", "name", title],
      ["name", "description", description],
      ["property", "og:title", title],
      ["property", "og:description", description],
      ["property", "og:url", url],
      ["name", "twitter:title", title],
      ["name", "twitter:description", description],
    ];
  for (const [attribute, key, value] of metas) {
    out = replaceOnce(
      out,
      metaPattern(attribute, key),
      `<meta ${attribute}="${key}" content="${value}">`,
      `meta ${key}`,
    );
  }
  out = replaceOnce(
    out,
    /<link\b[^>]*\brel=["']?canonical["']?[^>]*>/i,
    `<link rel="canonical" href="${url}">`,
    "canonical",
  );
  // the home page's WebSite block belongs on / only
  const ld = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: route.title,
    description: route.description,
    url,
    isPartOf: {
      "@type": "WebSite",
      name: "PuggieType",
      url: canonicalUrl("/"),
    },
  }).replace(/</g, "\\u003c");
  out = replaceOnce(
    out,
    /<script\b[^>]*\btype=["']?application\/ld\+json["']?[^>]*>[\s\S]*?<\/script>/i,
    `<script type="application/ld+json">${ld}</script>`,
    "JSON-LD",
  );
  out = replaceOnce(
    out,
    /<section\b[^>]*\bid=["']?siteIntro(?=["'\s>])[^>]*>[\s\S]*?<\/section>/i,
    compactIntro(intro),
    "#siteIntro section",
  );
  return out;
}
