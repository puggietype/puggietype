import { describe, expect, it } from "vitest";

import {
  PUGGIE_DARK,
  PUGGIE_LIGHT,
  resolveCardTheme,
} from "../../../../../../src/ts/components/pages/test/result/result-card/theme";
import { themes } from "../../../../../../src/ts/constants/themes";

describe("resolveCardTheme", () => {
  it("keeps puggie_dark and puggie_light as they are", () => {
    expect(resolveCardTheme(themes.puggie_dark)).toEqual({
      bg: "#161514",
      text: "#ece6dd",
      label: "#948c84",
      accent: "#e8a96b",
    });
    expect(resolveCardTheme(themes.puggie_light)).toEqual({
      bg: "#f7f2ea",
      text: "#2a2522",
      label: "#6b6157",
      accent: "#9a531d",
    });
  });

  it("its puggie tokens match constants/themes", () => {
    for (const [mine, theirs] of [
      [PUGGIE_DARK, themes.puggie_dark],
      [PUGGIE_LIGHT, themes.puggie_light],
    ] as const) {
      expect(mine).toEqual({
        bg: theirs.bg,
        text: theirs.text,
        main: theirs.main,
        sub: theirs.sub,
      });
    }
  });

  it("falls back to puggie_dark for a dark theme whose text misses 4.5:1", () => {
    const t = resolveCardTheme({
      bg: "#202020",
      text: "#505050",
      main: "#ff0000",
      sub: "#404040",
    });
    expect(t.bg).toBe(PUGGIE_DARK.bg);
    expect(t.text).toBe(PUGGIE_DARK.text);
  });

  it("falls back to puggie_light for a light theme whose text misses 4.5:1", () => {
    const t = resolveCardTheme({
      bg: "#f0f0f0",
      text: "#c0c0c0",
      main: "#aaaaaa",
      sub: "#dddddd",
    });
    expect(t.bg).toBe(PUGGIE_LIGHT.bg);
    expect(t.text).toBe(PUGGIE_LIGHT.text);
  });

  it("keeps a readable theme but swaps a low-contrast sub or main for text", () => {
    const t = resolveCardTheme({
      bg: "#000000",
      text: "#ffffff",
      main: "#111111",
      sub: "#222222",
    });
    expect(t).toEqual({
      bg: "#000000",
      text: "#ffffff",
      label: "#ffffff",
      accent: "#ffffff",
    });
  });

  it("treats colours it can't read as a fallback", () => {
    const t = resolveCardTheme({
      bg: "rgb(0,0,0)",
      text: "#ffffff",
      main: "#ffffff",
      sub: "#ffffff",
    });
    expect(t.bg).toBe(PUGGIE_DARK.bg);
  });
});
