import { describe, expect, it } from "vitest";
import {
  isRootIndexHtml,
  PRELOAD_CSS_MATCH,
} from "../../vite-plugins/inject-preload";

describe("inject-preload", () => {
  describe("PRELOAD_CSS_MATCH", () => {
    it("matches the main SPA stylesheet", () => {
      expect(PRELOAD_CSS_MATCH.test("css/puggietype.boaMr_d9.css")).toBe(true);
    });

    it("excludes static-page, static-boot, and standalone stylesheets", () => {
      expect(PRELOAD_CSS_MATCH.test("css/static-page.CSPUet5x.css")).toBe(
        false,
      );
      expect(PRELOAD_CSS_MATCH.test("css/static-boot.AbCd1234.css")).toBe(
        false,
      );
      expect(PRELOAD_CSS_MATCH.test("css/standalone.XyZ98765.css")).toBe(false);
    });
  });

  describe("isRootIndexHtml", () => {
    const root = "/repo/frontend/src";

    it("matches only the root SPA index.html", () => {
      expect(isRootIndexHtml("/repo/frontend/src/index.html", root)).toBe(true);
    });

    it("rejects nested guide/index.html and other static html files", () => {
      expect(isRootIndexHtml("/repo/frontend/src/guide/index.html", root)).toBe(
        false,
      );
      expect(isRootIndexHtml("/repo/frontend/src/faq.html", root)).toBe(false);
    });
  });
});
