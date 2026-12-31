import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { themes } from "../../src/ts/constants/themes";
import {
  AA,
  contrast,
  DEFAULT_PLAYER_COLORS,
  PLAYER_COLOR_VARS,
  playerColorsFor,
  rowFg,
  selfHighlight,
  selfPillText,
  selfTintPercent,
  THEME_PLAYER_COLORS,
  tintOver,
} from "../../src/ts/multiplayer/self-highlight";

const pillFg = (t: (typeof themes)[keyof typeof themes]): string => {
  const fg = selfPillText(t);
  if (fg === "var(--bg-color)") return t.bg;
  if (fg === "var(--text-color)") return t.text;
  return fg === "#000" ? "#000000" : "#ffffff";
};

describe("self highlight contrast", () => {
  it("contrast matches WCAG reference values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  it("tintOver mixes main into the base", () => {
    expect(
      tintOver(
        { bg: "#000000", main: "#ffffff", subAlt: "#000000", text: "#fff" },
        "#000000",
        50,
      ),
    ).toBe("#808080");
  });

  it("serika dark gets the full 12% tint and a bg-on-main pill", () => {
    expect(selfTintPercent(themes.serika_dark)).toBe(12);
    expect(selfPillText(themes.serika_dark)).toBe("var(--bg-color)");
  });

  it("serika (light, yellow main) pill falls back to the text color", () => {
    expect(selfPillText(themes.serika)).toBe("var(--text-color)");
  });

  it.each(Object.entries(themes))(
    "%s: tinted row and placed line keep text AA, pill AA",
    (_name, t) => {
      const pct = selfTintPercent(t);
      for (const base of [t.subAlt, t.bg]) {
        const before = contrast(t.text, base);
        const after = contrast(t.text, tintOver(t, base, pct));
        expect(after).toBeGreaterThanOrEqual(Math.min(AA, before) - 1e-9);
      }
      expect(contrast(pillFg(t), t.main)).toBeGreaterThanOrEqual(AA);
    },
  );

  // SH-01: every color on your own row, every theme, vs the untinted row
  const ROOT = join(__dirname, "../..");
  const oppsIn = (css: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const m of css.matchAll(
      /--(opp(?:1[0-6]|[1-9])):\s*(#[0-9a-fA-F]{6})/g,
    )) {
      out[m[1] as string] = (m[2] as string).toLowerCase();
    }
    return out;
  };

  it("player color table matches core.scss and every theme css", () => {
    const core = oppsIn(
      readFileSync(join(ROOT, "src/styles/core.scss"), "utf8"),
    );
    expect(core).toEqual(DEFAULT_PLAYER_COLORS);
    const dir = join(ROOT, "static/themes");
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".css"))) {
      const name = f.replace(/\.css$/, "");
      const own = oppsIn(readFileSync(join(dir, f), "utf8"));
      if (Object.keys(own).length === 0) {
        expect(THEME_PLAYER_COLORS[name]).toBeUndefined();
        continue;
      }
      const t = themes[name as keyof typeof themes];
      expect({ name, colors: playerColorsFor(t, name) }).toEqual({
        name,
        colors: { ...DEFAULT_PLAYER_COLORS, ...own },
      });
    }
  });

  it.each(Object.entries(themes))(
    "%s: every color on your tinted row is AA or no worse than untinted",
    (name, t) => {
      const hl = selfHighlight(t, name);
      const opps = playerColorsFor(t, name);
      const row: [string, string, boolean][] = [
        ["text", t.text, false],
        ["sub", t.sub, hl.subToText],
        ["error", t.error, hl.errorToText],
        ...PLAYER_COLOR_VARS.map(
          (k) =>
            [k, opps[k], hl.playerToText.has(k)] as [string, string, boolean],
        ),
      ];
      const tinted = tintOver(t, t.subAlt, hl.pct);
      for (const [label, color, toText] of row) {
        const shown = toText ? t.text : color;
        const before = contrast(color, t.subAlt);
        const after = contrast(shown, tinted);
        expect({ label, ok: after >= Math.min(AA, before) - 1e-9 }).toEqual({
          label,
          ok: true,
        });
        expect(rowFg(t, color, t.subAlt, hl.pct).ratio).toBeCloseTo(after, 9);
      }
      // placed line on bg: text only
      const pb = contrast(t.text, t.bg);
      expect(
        contrast(t.text, tintOver(t, t.bg, hl.pct)),
      ).toBeGreaterThanOrEqual(Math.min(AA, pb) - 1e-9);
    },
  );

  it("QA SH-01 themes: raw (sub) and rank are AA on your row", () => {
    for (const name of [
      "puggie_dark",
      "puggie_light",
      "serika_dark",
      "dracula",
      "midnight_chow",
    ] as const) {
      const t = themes[name];
      const hl = selfHighlight(t, name);
      const bg = tintOver(t, t.subAlt, hl.pct);
      const raw = hl.subToText ? t.text : t.sub;
      expect({ name, raw: contrast(raw, bg) >= AA }).toEqual({
        name,
        raw: true,
      });
      const opps = playerColorsFor(t, name);
      for (const k of PLAYER_COLOR_VARS) {
        const c = hl.playerToText.has(k) ? t.text : opps[k];
        expect({ name, k, ok: contrast(c, bg) >= AA }).toEqual({
          name,
          k,
          ok: true,
        });
      }
    }
  });

  it("player color table covers opp1..opp16", () => {
    expect(PLAYER_COLOR_VARS).toHaveLength(16);
    expect(Object.keys(DEFAULT_PLAYER_COLORS)).toHaveLength(16);
  });

  // 16-player rooms: opp9..opp16 are AA on the puggie theme surfaces
  it.each(["puggie_dark", "puggie_light", "midnight_chow"] as const)(
    "%s: opp9..opp16 are AA on bg and subAlt",
    (name) => {
      const t = themes[name];
      const opps = playerColorsFor(t, name);
      for (const k of PLAYER_COLOR_VARS.slice(8)) {
        for (const base of [t.bg, t.subAlt]) {
          expect({ k, ok: contrast(opps[k], base) >= AA }).toEqual({
            k,
            ok: true,
          });
        }
      }
    },
  );

  const worst = (c: string, t: { bg: string; subAlt: string }): number =>
    Math.min(contrast(c, t.bg), contrast(c, t.subAlt));
  // CIE76 delta E (sRGB D65 -> Lab), enough to tell two colors apart
  const lab = (hex: string): [number, number, number] => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    const f = (x: number): number =>
      x > 0.008856 ? Math.cbrt(x) : 7.787 * x + 16 / 116;
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
    const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const deltaE = (a: string, b: string): number => {
    const [p, q] = [lab(a), lab(b)];
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  };

  it("puggie_light opp13 is clearly apart from the other 15 (QA F-03)", () => {
    const t = themes.puggie_light;
    const opps = playerColorsFor(t, "puggie_light");
    expect(worst(opps.opp13, t)).toBeGreaterThanOrEqual(AA);
    for (const k of PLAYER_COLOR_VARS.filter((x) => x !== "opp13")) {
      expect({ k, far: deltaE(opps.opp13, opps[k]) >= 15 }).toEqual({
        k,
        far: true,
      });
    }
  });

  // QA F-05: themes without their own --opp* used the dark palette (~1.3:1 on camping)
  it.each(Object.entries(themes).filter(([n]) => !THEME_PLAYER_COLORS[n]))(
    "%s: fitted player colors read on bg and sub-alt and stay distinct",
    (name, t) => {
      const opps = Object.values(playerColorsFor(t, name));
      const room = Math.max(worst("#000000", t), worst("#ffffff", t));
      const min = Math.min(...opps.map((c) => worst(c, t)));
      if (room >= 5.4) expect(min).toBeGreaterThanOrEqual(AA);
      else expect(min).toBeGreaterThanOrEqual(Math.min(3, room / 1.25) - 0.01);
      // never worse than the old dark-palette fallback
      const before = Math.min(
        ...Object.values(DEFAULT_PLAYER_COLORS).map((c) => worst(c, t)),
      );
      expect(min).toBeGreaterThanOrEqual(before);
      for (const [i, a] of opps.entries()) {
        for (const b of opps.slice(i + 1)) {
          expect(deltaE(a, b)).toBeGreaterThan(2.3);
        }
      }
    },
  );

  it("custom colors get fitted too", () => {
    const t = { bg: "#ffffff", subAlt: "#eeeeee" };
    const opps = Object.values(playerColorsFor(t, "custom"));
    expect(Math.min(...opps.map((c) => worst(c, t)))).toBeGreaterThanOrEqual(
      AA,
    );
  });

  it("selfTintPercent with no extra colors still only checks text", () => {
    expect(selfTintPercent(themes.serika_dark)).toBe(12);
  });
});
