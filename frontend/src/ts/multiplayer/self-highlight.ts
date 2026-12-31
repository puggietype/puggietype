import type { Theme } from "../constants/themes";

import { blendTwoHexColors, hexToRgb } from "../utils/colors";

type Colors = Pick<Theme, "bg" | "main" | "subAlt" | "text">;

export const PLAYER_COLOR_VARS = [
  "opp1",
  "opp2",
  "opp3",
  "opp4",
  "opp5",
  "opp6",
  "opp7",
  "opp8",
  "opp9",
  "opp10",
  "opp11",
  "opp12",
  "opp13",
  "opp14",
  "opp15",
  "opp16",
] as const;

/** WCAG AA for normal text */
export const AA = 4.5;
/** main-color tint steps tried for your own row, strongest first */
const TINTS = [12, 10, 8, 6, 4, 2] as const;

function luminance(hex: string): number {
  const rgb = hexToRgb(hex) ?? { r: 0, g: 0, b: 0 };
  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two opaque hex colors */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/** what `color-mix(in srgb, main pct%, transparent)` looks like over base */
export function tintOver(c: Colors, base: string, pct: number): string {
  return blendTwoHexColors(base, c.main, pct / 100).slice(0, 7);
}

/** what a row color ends up as on your tinted row: itself, or the text color if that reads better */
export function rowFg(
  c: Colors,
  color: string,
  base: string,
  pct: number,
): { useText: boolean; ratio: number } {
  const bg = tintOver(c, base, pct);
  const own = contrast(color, bg);
  const txt = contrast(c.text, bg);
  // fall back only when the color misses AA and the text color reads better
  return own < AA && txt > own
    ? { useText: true, ratio: txt }
    : { useText: false, ratio: own };
}

/**
 * Strongest tint (percent of --main-color) for your own row and "you placed"
 * line such that every color shown there (text, plus `rowColors`: sub, error,
 * player colors) reads at >= 4.5:1 on the tinted background, or, for a color
 * already under AA untinted, no worse than its own untinted contrast. A color
 * that misses AA is drawn in the text color when that reads better (see
 * rowFg/selfRowFallbacks). 0 (no tint; bar, bold name and pill still mark
 * the row) if no tint fits.
 */
export function selfTintPercent(
  c: Colors,
  rowColors: readonly string[] = [],
): number {
  const ok = (base: string, pct: number): boolean => {
    for (const color of [c.text, ...rowColors]) {
      const before = rowFg(c, color, base, 0).ratio;
      const after = rowFg(c, color, base, pct).ratio;
      if (after < Math.min(AA, before)) return false;
    }
    return true;
  };
  return TINTS.find((pct) => ok(c.subAlt, pct) && ok(c.bg, pct)) ?? 0;
}

/**
 * Text color for the main-color "You" pill: the theme bg when it reads (the
 * usual look), else the theme text color, else plain black/white.
 */
export function selfPillText(c: Colors): string {
  if (contrast(c.bg, c.main) >= AA) return "var(--bg-color)";
  if (contrast(c.text, c.main) >= AA) return "var(--text-color)";
  return contrast("#000000", c.main) >= contrast("#ffffff", c.main)
    ? "#000"
    : "#fff";
}

export type PlayerColorVar = (typeof PLAYER_COLOR_VARS)[number];

/** --opp1..16 from src/styles/core.scss (used by every theme without its own) */
export const DEFAULT_PLAYER_COLORS: Record<PlayerColorVar, string> = {
  opp1: "#5db7ee",
  opp2: "#3dbe9a",
  opp3: "#c58bd9",
  opp4: "#e6d85c",
  opp5: "#f0a35e",
  opp6: "#ef7fa6",
  opp7: "#9bd35a",
  opp8: "#ee6f6f",
  opp9: "#4fd6d6",
  opp10: "#8c9cf7",
  opp11: "#d6b48a",
  opp12: "#e27fe0",
  opp13: "#7ee8c4",
  opp14: "#ff9d85",
  opp15: "#c2c7d0",
  opp16: "#b5a0ff",
};

/** light-theme base palette: puggie_light's (AA on its cream bg) */
export const LIGHT_PLAYER_COLORS: Record<PlayerColorVar, string> = {
  opp1: "#1f69a8",
  opp2: "#11795a",
  opp3: "#8a479f",
  opp4: "#76680a",
  opp5: "#a8520c",
  opp6: "#b0346a",
  opp7: "#4a7a10",
  opp8: "#b42f2f",
  opp9: "#0a6870",
  opp10: "#4152c4",
  opp11: "#80592a",
  opp12: "#a3279f",
  opp13: "#645c8f",
  opp14: "#a84630",
  opp15: "#5c636e",
  opp16: "#6745c0",
};

/** themes whose static/themes/<name>.css overrides --opp1..16 (a spec keeps this in sync) */
export const THEME_PLAYER_COLORS: Partial<
  Record<string, Record<PlayerColorVar, string>>
> = {
  puggie_dark: DEFAULT_PLAYER_COLORS,
  puggie_light: LIGHT_PLAYER_COLORS,
  midnight_chow: {
    opp1: "#7cc6f2",
    opp2: "#4fd1a8",
    opp3: "#d49be6",
    opp4: "#ddeb72",
    opp5: "#f5b072",
    opp6: "#f590b5",
    opp7: "#aee06c",
    opp8: "#f38282",
    opp9: "#5ee0e0",
    opp10: "#9eacf9",
    opp11: "#e0c29c",
    opp12: "#e891e6",
    opp13: "#8eecc9",
    opp14: "#ffa991",
    opp15: "#ccd1da",
    opp16: "#c2b0ff",
  },
};

type Vec3 = [number, number, number];

const toLinear = (v: number): number =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const toGamma = (v: number): number =>
  v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;

/** hex -> OKLCh [L, C, h in radians] */
function toOklch(hex: string): Vec3 {
  const rgb = hexToRgb(hex) ?? { r: 0, g: 0, b: 0 };
  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map((v) => toLinear(v / 255)) as Vec3;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}

function oklchToLinear(L: number, C: number, h: number): Vec3 {
  const A = C * Math.cos(h);
  const B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** OKLCh -> hex, dropping chroma (not hue or lightness) until it fits sRGB */
function fromOklch(L: number, C: number, h: number): string {
  const inGamut = (c: number): boolean =>
    oklchToLinear(L, c, h).every((v) => v >= -1e-4 && v <= 1 + 1e-4);
  let chroma = C;
  if (!inGamut(chroma)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(mid)) lo = mid;
      else hi = mid;
    }
    chroma = lo;
  }
  const byte = (v: number): string =>
    Math.round(255 * toGamma(Math.min(1, Math.max(0, v))))
      .toString(16)
      .padStart(2, "0");
  return `#${oklchToLinear(L, chroma, h).map(byte).join("")}`;
}

type Surfaces = Pick<Theme, "bg" | "subAlt">;
type Palette = Record<PlayerColorVar, string>;

const worst = (color: string, t: Surfaces): number =>
  Math.min(contrast(color, t.bg), contrast(color, t.subAlt));

/** OKLab distance (0..~1); the base palettes are >= 0.04 apart */
function distance(a: string, b: string): number {
  const [La, Ca, ha] = toOklch(a);
  const [Lb, Cb, hb] = toOklch(b);
  return Math.hypot(
    La - Lb,
    Ca * Math.cos(ha) - Cb * Math.cos(hb),
    Ca * Math.sin(ha) - Cb * Math.sin(hb),
  );
}

/** `color` if it reads at `target` on bg and sub-alt, else the same hue moved in OKLab lightness (dir -1 darker, 1 lighter) until it does, or as far as it goes */
function fitColor(
  color: string,
  t: Surfaces,
  target: number,
  dir: number,
): string {
  if (worst(color, t) >= target) return color;
  const [L, C, h] = toOklch(color);
  let best = color;
  for (let l = L + dir * 0.01; l >= 0 && l <= 1; l += dir * 0.01) {
    const c = fromOklch(l, C, h);
    if (worst(c, t) > worst(best, t)) best = c;
    if (worst(c, t) >= target) break;
  }
  return best;
}

/** lightening/darkening can land two colors on the same shade: push one of each too-close pair further (more contrast, never less) */
function separate(pal: Palette, base: Palette, dir: number): void {
  const stuck = new Set<string>();
  for (let i = 0; i < 300; i++) {
    let close: [number, PlayerColorVar, PlayerColorVar] | undefined;
    for (const [x, a] of PLAYER_COLOR_VARS.entries()) {
      for (const b of PLAYER_COLOR_VARS.slice(x + 1)) {
        if (stuck.has(a + b)) continue;
        const d = distance(pal[a], pal[b]);
        if (d < 0.04 && (!close || d < close[0])) close = [d, a, b];
      }
    }
    if (!close) return;
    const [, a, b] = close;
    // move the one already further along, so the pair keeps its order
    const k = (toOklch(pal[a])[0] - toOklch(pal[b])[0]) * dir >= 0 ? a : b;
    const [L, C, h] = toOklch(pal[k]);
    const l = L + dir * 0.02;
    if (l < 0.2 || l > 0.96) stuck.add(a + b);
    else pal[k] = fromOklch(l, Math.max(C, toOklch(base[k])[1]), h);
  }
}

/**
 * Light themes start from the light palette and darken colors, dark themes
 * from the dark one and lighten (whichever of black/white reads better on
 * both bg and sub-alt). Target is AA, lowered on mid-tone themes where even
 * black/white barely reach it (to keep some room for distinct colors), but
 * not below 3:1 unless the theme can't fit that.
 */
function fitPalette(t: Surfaces): Palette {
  const black = worst("#000000", t);
  const white = worst("#ffffff", t);
  const dir = black >= white ? -1 : 1;
  const base = dir < 0 ? LIGHT_PLAYER_COLORS : DEFAULT_PLAYER_COLORS;
  const room = Math.max(black, white);
  const target = Math.min(
    AA,
    room >= 3.6 ? Math.max(3, room / 1.2) : room / 1.25,
  );
  const pal = Object.fromEntries(
    PLAYER_COLOR_VARS.map((k) => [k, fitColor(base[k], t, target, dir)]),
  ) as Palette;
  separate(pal, base, dir);
  return pal;
}

const fitted = new Map<string, Palette>();

/**
 * Player colors (--opp1..16) for a theme: its own from static/themes/<name>.css
 * when it has them, else the light or dark base palette fitted to its bg and
 * sub-alt (see fitPalette). Theme.tsx writes these to --opp1..16.
 */
export function playerColorsFor(t: Surfaces, themeName?: string): Palette {
  const own =
    themeName === undefined ? undefined : THEME_PLAYER_COLORS[themeName];
  if (own) return own;
  const key = `${t.bg}|${t.subAlt}`;
  let colors = fitted.get(key);
  if (!colors) {
    colors = fitPalette(t);
    if (fitted.size > 32) fitted.clear();
    fitted.set(key, colors);
  }
  return colors;
}

type RowTheme = Colors & Pick<Theme, "sub" | "error">;

/** every color that can appear on your own row besides text: sub, error and all 16 player colors */
export function selfRowColors(t: RowTheme, themeName: string): string[] {
  return [t.sub, t.error, ...Object.values(playerColorsFor(t, themeName))];
}

/** tint + which colors fall back to text, for the current theme */
export function selfHighlight(
  t: RowTheme,
  themeName: string,
): {
  pct: number;
  subToText: boolean;
  errorToText: boolean;
  playerToText: Set<PlayerColorVar>;
} {
  const colors = selfRowColors(t, themeName);
  const pct = selfTintPercent(t, colors);
  const fb = (color: string): boolean => rowFg(t, color, t.subAlt, pct).useText;
  const pc = playerColorsFor(t, themeName);
  return {
    pct,
    subToText: fb(t.sub),
    errorToText: fb(t.error),
    playerToText: new Set(PLAYER_COLOR_VARS.filter((k) => fb(pc[k]))),
  };
}
