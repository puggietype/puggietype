import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";

const header = readFileSync(
  path.resolve(__dirname, "../src/html/static-page/header.html"),
  "utf-8",
);

describe("static page header logo", () => {
  it("accessible name contains the visible tagline and wordmark (WCAG 2.5.3)", () => {
    const logo = /<a id="logo"[^>]*>([\s\S]*?)<\/a>/.exec(header);
    expect(logo).not.toBeNull();
    const label = /aria-label="([^"]*)"/.exec(logo?.[0] ?? "")?.[1];
    expect(label).toBe("type fast. stay cute. puggietype home");
    const visible = (logo?.[1] ?? "")
      .replace(/<svg[\s\S]*?<\/svg>/g, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    expect(visible).toBe("type fast. stay cute. puggietype");
    expect(label?.startsWith(visible)).toBe(true);
  });
});
