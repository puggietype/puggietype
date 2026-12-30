import type { Request } from "@playwright/test";

/**
 * Safe summary of a Google request for consent assertion messages: host,
 * path, method and, per event row, en, gcs, npa and gcd. Nothing else from
 * the query, body, headers or cookies (no cid, sid, dl, dr, uid). Missing
 * params print `<absent>`, empty ones `""`.
 */

type RequestLike = Pick<Request, "url" | "method" | "postData">;

const FIELDS = ["en", "gcs", "npa", "gcd"] as const;

function fieldText(value: string | null | undefined): string {
  if (value === null || value === undefined) return "<absent>";
  if (value === "") return '""';
  // these are short codes; anything else is cut and masked
  return value.slice(0, 64).replace(/[^\w.:-]/g, "?");
}

/** Path only; long or opaque segments are masked, never the query. */
function safePath(url: URL): string {
  const segments = url.pathname.split("/").map((segment) => {
    if (segment.length > 40) return `<${segment.length} chars>`;
    return segment.replace(/[^\w.:~-]/g, "?");
  });
  return segments.join("/").slice(0, 160);
}

function postRows(request: RequestLike): URLSearchParams[] {
  let body: string | null = null;
  try {
    body = request.postData();
  } catch {
    body = null;
  }
  return (body ?? "")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => new URLSearchParams(line));
}

/** One line per event row (a batched POST has one row per body line). */
export function describeGoogleRequest(request: RequestLike): string {
  let url: URL;
  try {
    url = new URL(request.url());
  } catch {
    return `${request.method()} <unparseable url>`;
  }
  const head = `${request.method()} ${url.hostname}${safePath(url)}`;
  const rows = postRows(request);
  const pick = (name: string, row?: URLSearchParams): string | null =>
    row?.get(name) ?? url.searchParams.get(name);
  const describe = (row?: URLSearchParams): string =>
    FIELDS.map((name) => `${name}=${fieldText(pick(name, row))}`).join(" ");
  if (rows.length === 0) return `${head} ${describe()}`;
  return rows.map((row) => `${head} ${describe(row)}`).join(" | ");
}

/** For URLs only (no method or body), e.g. the static fake beacons. */
export function describeGoogleUrl(url: string, method = "GET"): string {
  return describeGoogleRequest({
    url: () => url,
    method: () => method,
    postData: () => null,
  });
}

/** Page URL shape for messages: path plus query keys, no values or hash. */
export function urlShape(value: string): string {
  try {
    const url = new URL(value);
    const keys = [...url.searchParams.keys()];
    const query = keys.length ? `?keys=${keys.join(",")}` : "";
    return `${url.pathname}${query}${url.hash ? "#<hash>" : ""}`;
  } catch {
    return "<unparseable url>";
  }
}
