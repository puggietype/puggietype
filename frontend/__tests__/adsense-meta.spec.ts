import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KIDS_CSP_PATHS } from "../vite-plugins/kids-csp-paths";

const ADSENSE_META =
  '<meta name="google-adsense-account" content="ca-pub-8233445679738428" />';

const srcDir = path.resolve(__dirname, "../src");
const viteConfig = readFileSync(
  path.resolve(__dirname, "../vite.config.ts"),
  "utf-8",
);

// every html entry the build emits (rolldownOptions.input)
const entries = [
  ...viteConfig.matchAll(
    /path\.resolve\(\s*__dirname,\s*"src\/([^"]+\.html)"/g,
  ),
].map((m) => m[1] as string);

// kids guides carry no ads markup (kids-csp.spec.ts); the email handler is a
// noindex utility page
const excluded = new Set([
  ...KIDS_CSP_PATHS.filter((p) => !p.endsWith("/")).map(
    (p) => `${p.slice(1)}.html`,
  ),
  "email-handler.html",
]);

describe("google-adsense-account meta", () => {
  it("finds the html entries", () => {
    expect(entries).toContain("index.html");
    expect(entries).toContain("creators.html");
    expect(entries.length).toBeGreaterThan(20);
  });

  for (const entry of entries.filter((e) => !excluded.has(e))) {
    it(`${entry} has it once`, () => {
      const html = readFileSync(path.join(srcDir, entry), "utf-8");
      expect(html.split(ADSENSE_META)).toHaveLength(2);
    });
  }

  for (const entry of excluded) {
    it(`${entry} has none`, () => {
      const html = readFileSync(path.join(srcDir, entry), "utf-8");
      expect(html).not.toContain("google-adsense-account");
    });
  }
});
