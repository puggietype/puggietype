import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";

const html = readFileSync(
  path.resolve(__dirname, "../src/creators.html"),
  "utf-8",
);
const footer = readFileSync(
  path.resolve(__dirname, "../src/html/static-page/footer.html"),
  "utf-8",
);
const text = html.replace(/\s+/g, " ");

describe("creators page", () => {
  it("has the approved title, canonical url and one h1", () => {
    expect(html).toContain("<title>Creators welcome | PuggieType</title>");
    expect(html).toContain(
      '<link rel="canonical" href="https://puggietype.com/creators" />',
    );
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html).toContain('<html lang="en">');
  });

  it("uses support@puggietype.com as the contact", () => {
    expect(html).toContain('href="mailto:support@puggietype.com"');
  });

  it("has no ads, ad scripts or support prompts", () => {
    // the site-wide account verification meta is the only adsense markup
    const withoutAccountMeta = html.replace(
      '<meta name="google-adsense-account" content="ca-pub-8233445679738428" />',
      "",
    );
    expect(withoutAccountMeta).not.toMatch(
      /adsense|adsbygoogle|ca-pub-|ko-fi|kofi|sponsor|donat/i,
    );
    expect(html).not.toMatch(/<script(?![^>]*application\/ld\+json)/);
  });

  it("keeps the 13+ notes and the approved licensing paragraph", () => {
    expect(text).toContain("Multiplayer races are for ages 13+.");
    expect(text).toContain("only share links where your audience is 13+.");
    expect(text).toContain(
      "PuggieType's website code is open source under the GPL-3.0 license. That license covers the code and our current pug artwork. It doesn't give you any trademark rights in the PuggieType name, logo or pug mascot",
    );
    expect(text).toContain(
      "PuggieType is an independent project and is not affiliated with or endorsed by Monkeytype.",
    );
    expect(html).not.toContain("REWRITTEN");
  });

  it("sends step 1 to the race page", () => {
    expect(html).toContain('<a href="/race">puggietype.com</a>');
  });

  it("sets a theme-color for dark and light", () => {
    expect(html).toMatch(
      /name="theme-color"\s+content="#161514"\s+media="\(prefers-color-scheme: dark\)"/,
    );
    expect(html).toMatch(
      /name="theme-color"\s+content="#f7f2ea"\s+media="\(prefers-color-scheme: light\)"/,
    );
  });

  it("is linked from the static footer", () => {
    expect(footer).toContain('<a href="/creators">Creators</a>');
  });
});
