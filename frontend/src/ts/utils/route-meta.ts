import {
  HOME_SEO,
  NOINDEX_ROBOTS,
  PRERENDERED_ROUTES,
  isIndexableAppPath,
  type RouteSeo,
} from "../constants/route-seo";
import { canonicalUrl } from "./site-url";

/** Own title and description for pages with a prerendered route (race, leaderboards). */
export function pageSeo(pageId: string): RouteSeo | undefined {
  return PRERENDERED_ROUTES.find((route) => route.page === pageId);
}

function setMeta(
  attribute: "name" | "property",
  key: string,
  content: string,
): void {
  let tag = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (tag === null) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

/**
 * Keeps the head in step with client-side navigation and in-page URL
 * changes (a race lobby's /r/CODE): canonical and og:url for the path, the
 * description and share tags of the shown page (the home page's for pages
 * without their own), and robots noindex everywhere except the indexable app
 * paths.
 */
export function updateRouteMeta(pageId: string, pathname: string): void {
  const url = canonicalUrl(pathname);
  setMeta("property", "og:url", url);
  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (canonical === null) {
    canonical = document.createElement("link");
    canonical.setAttribute("rel", "canonical");
    document.head.appendChild(canonical);
  }
  canonical.setAttribute("href", url);

  const seo = pageSeo(pageId) ?? HOME_SEO;
  setMeta("name", "description", seo.description);
  setMeta("property", "og:title", seo.title);
  setMeta("property", "og:description", seo.description);
  setMeta("name", "twitter:title", seo.title);
  setMeta("name", "twitter:description", seo.description);

  const robots = document.head.querySelector('meta[name="robots"]');
  if (isIndexableAppPath(pathname)) {
    robots?.remove();
  } else {
    setMeta("name", "robots", NOINDEX_ROBOTS);
  }
}
