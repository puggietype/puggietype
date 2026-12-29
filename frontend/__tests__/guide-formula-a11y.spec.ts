import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const guideDir = path.resolve(__dirname, "../src/guide");
const guides = readdirSync(guideDir).filter((f) => f.endsWith(".html"));

// axe scrollable-region-focusable: .formula blocks scroll horizontally
describe("guide .formula blocks are keyboard-scrollable regions", () => {
  it.each(guides)("%s", (file) => {
    const html = readFileSync(path.join(guideDir, file), "utf-8");
    const tags = [
      ...html.matchAll(/<(?:div|pre)\b[^>]*\bclass="formula"[^>]*>/g),
    ].map((m) => m[0]);
    for (const tag of tags) {
      expect(tag).toContain('tabindex="0"');
      expect(tag).toContain('role="region"');
      expect(tag).toMatch(/aria-label="[^"]+"/);
    }
  });
});
