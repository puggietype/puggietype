/**
 * ?quote=<id> (raceAgain flag): open the test page on one quote of the
 * current language. Pure helpers; url-handler applies it.
 */

export const QUOTE_PARAM = "quote";
export const LANG_PARAM = "lang";

/** params that start another flow: a ?quote= next to them is ignored */
const OTHER_FLOW_PARAMS = ["testSettings", "challenge", "room", "daily"];

/**
 * a positive integer id (no sign, no leading zero, at most 9 digits) and the
 * optional &lang= (quote ids are per language), or undefined
 */
export function parseQuoteParam(
  search: string,
): { id: number; lang?: string } | undefined {
  const params = new URLSearchParams(search);
  const value = params.get(QUOTE_PARAM);
  if (value === null || !/^[1-9]\d{0,8}$/.test(value)) return undefined;
  if (OTHER_FLOW_PARAMS.some((p) => params.has(p))) return undefined;
  const lang = params.get(LANG_PARAM);
  if (lang === null) return { id: Number(value) };
  if (!/^[a-z0-9_]{1,40}$/.test(lang)) return undefined;
  return { id: Number(value), lang };
}

/** a ?quote= link for `lang` (the quote's language, size suffix removed) */
export function buildQuoteLink(
  origin: string,
  id: number,
  lang: string,
): string {
  const params = new URLSearchParams({
    [QUOTE_PARAM]: String(id),
    [LANG_PARAM]: lang,
  });
  return `${origin}/?${params.toString()}`;
}

/** the url without ?quote=/&lang= (other params and the hash kept), or undefined if no ?quote= */
export function stripQuoteParam(href: string): string | undefined {
  const url = new URL(href);
  if (!url.searchParams.has(QUOTE_PARAM)) return undefined;
  url.searchParams.delete(QUOTE_PARAM);
  url.searchParams.delete(LANG_PARAM);
  return url.pathname + url.search + url.hash;
}
