import type { Theme } from "../../../../../constants/themes";

import { AA, contrast } from "../../../../../multiplayer/self-highlight";
import { NON_TEXT } from "../../../../../multiplayer/theme-contrast";

/** puggie_dark / puggie_light (constants/themes.ts; a spec keeps them in sync) */
export const PUGGIE_DARK: CardThemeInput = {
  bg: "#161514",
  text: "#ece6dd",
  main: "#e8a96b",
  sub: "#948c84",
};
export const PUGGIE_LIGHT: CardThemeInput = {
  bg: "#f7f2ea",
  text: "#2a2522",
  main: "#9a531d",
  sub: "#6b6157",
};

export type CardThemeInput = Pick<Theme, "bg" | "text" | "main" | "sub">;

/** colours the card draws with, all opaque #rrggbb */
export type CardTheme = {
  bg: string;
  /** body figures, the date, the site mark and the handle (>= 4.5:1) */
  text: string;
  /** small labels (>= 4.5:1) */
  label: string;
  /** the big speed figure (>= 3:1) */
  accent: string;
};

function toHex(color: string): string | undefined {
  const c = color.trim().toLowerCase();
  if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(c)) return c.slice(0, 7);
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])?$/.exec(c);
  if (short !== null) {
    const [, r, g, b] = short as unknown as [string, string, string, string];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return undefined;
}

function luminanceDistance(a: string, b: string): number {
  // contrast against black is a monotonic stand-in for luminance
  return Math.abs(contrast(a, "#000000") - contrast(b, "#000000"));
}

function pick(t: Record<keyof CardThemeInput, string>): CardTheme {
  return {
    bg: t.bg,
    text: t.text,
    label: contrast(t.sub, t.bg) >= AA ? t.sub : t.text,
    accent: contrast(t.main, t.bg) >= NON_TEXT ? t.main : t.text,
  };
}

/**
 * The active theme when its text reads at AA on its bg; otherwise
 * puggie_dark or puggie_light, whichever bg is closer to the current one.
 * Within a theme, sub/main fall back to text when they miss their ratio.
 */
export function resolveCardTheme(theme: CardThemeInput): CardTheme {
  const dark = PUGGIE_DARK;
  const light = PUGGIE_LIGHT;
  const bg = toHex(theme.bg);
  const text = toHex(theme.text);
  const main = toHex(theme.main);
  const sub = toHex(theme.sub);
  if (
    bg !== undefined &&
    text !== undefined &&
    main !== undefined &&
    sub !== undefined &&
    contrast(text, bg) >= AA
  ) {
    return pick({ bg, text, main, sub });
  }
  const fallback =
    bg !== undefined &&
    luminanceDistance(bg, light.bg) < luminanceDistance(bg, dark.bg)
      ? light
      : dark;
  return pick(fallback);
}
