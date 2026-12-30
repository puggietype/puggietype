import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { skipNgrokWarning } from "./tunnel";

// Personal stats page (personalStats flag, on by default since Dec 2026; the
// "keep stats on this device" switch is still off by default). Needs the dev
// server: seeding goes through the dev-only window.__mt.stats helper.

const KEY = "puggie-stats";
const OPT_IN = "puggie-stats-enabled";
/** levels and badges (progressLevels); written and reset with puggie-stats */
const PROGRESS = "puggie-progress";
/** no ?flags=: the shipped default (flag on, keep stats off) */
const ON = "";
const OFF = "?flags=none";
const SHOTS = process.env["STATS_SHOTS_DIR"];

async function waitForMt(page: Page): Promise<void> {
  await page.waitForFunction(
    () => (window as unknown as { __mt?: unknown }).__mt !== undefined,
    undefined,
    { timeout: 60_000 },
  );
}

/** seeds ~120 tests (and turns keep stats on), then opens /stats with the flag on */
async function openSeeded(page: Page): Promise<void> {
  await page.goto(`/${ON}`);
  await waitForMt(page);
  await page.evaluate(() =>
    (
      window as unknown as { __mt: { stats: { seed: () => void } } }
    ).__mt.stats.seed(),
  );
  await page.goto(`/stats${ON}`);
  await expect(page.getByTestId("stats-page")).toBeVisible({ timeout: 60_000 });
}

const heading = (page: Page): Locator =>
  page.getByTestId("stats-page").locator("h1");

async function seriousAxe(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page })
    .include('[data-testid="stats-page"]')
    .analyze();
  return results.violations
    .filter((v) => v.impact === "critical" || v.impact === "serious")
    .map(
      (v) =>
        `${v.id} (${v.nodes.length}): ${v.nodes
          .slice(0, 5)
          .map((n) => n.target.join(" "))
          .join(", ")}`,
    );
}

async function activeWord(page: Page): Promise<string> {
  return page.$$eval("#words .word.active letter", (ls) =>
    ls.map((l) => l.textContent ?? "").join(""),
  );
}

/** types the words 10 test (config seeded by `wordsTen`) to the end */
async function finishWords10(page: Page): Promise<void> {
  await expect(page.locator("#words .word")).toHaveCount(10, {
    timeout: 60_000,
  });
  for (let i = 0; i < 10; i++) {
    const w = await activeWord(page);
    await page.keyboard.type(i === 9 ? w : `${w} `, { delay: 20 });
  }
  await expect(page.locator("#result")).toBeVisible({ timeout: 15_000 });
}

const stored = async (page: Page, key: string): Promise<string | null> =>
  page.evaluate((k) => localStorage.getItem(k), key);

const storedResults = async (page: Page): Promise<number> =>
  page.evaluate(
    (k) =>
      (
        JSON.parse(localStorage.getItem(k) ?? "null") as {
          results: unknown[];
        } | null
      )?.results.length ?? 0,
    KEY,
  );

/** opens the test page and finishes a words 10 test */
async function playWords10(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.locator("#words .word").first()).toBeVisible({
    timeout: 60_000,
  });
  await finishWords10(page);
}

async function wordsTen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem(
      "config",
      JSON.stringify({ mode: "words", words: 10 }),
    );
  });
}

test.beforeEach(async ({ context }) => {
  await skipNgrokWarning(context);
  // consent answered (all optional off) so the banner doesn't cover the page
  await context.addInitScript(() => {
    localStorage.setItem(
      "acceptedCookies",
      JSON.stringify({
        security: true,
        analytics: false,
        doNotSellOrShare: false,
      }),
    );
  });
});

test("seeded: every section, table toggle, reset to the empty state", async ({
  page,
}) => {
  await openSeeded(page);
  await expect(heading(page)).toHaveText("your stats");
  await expect(page.getByTestId("stats-tile")).toHaveCount(6);
  for (const id of [
    "stats-speed-chart",
    "stats-accuracy-chart",
    "stats-bests",
    "stats-streak",
    "stats-weak-keys",
    "stats-recent",
  ]) {
    await expect(page.getByTestId(id), id).toBeVisible();
  }
  await expect(page.getByTestId("stats-recent-row")).toHaveCount(10);
  await expect(page.getByTestId("stats-strip").locator("li")).toHaveCount(30);
  await expect(page.getByTestId("stats-speed-chart")).toHaveAttribute(
    "role",
    "img",
  );

  await page.getByTestId("stats-speed-toggle").click();
  const table = page.getByTestId("stats-speed-table");
  await expect(table).toBeVisible();
  await expect(table.locator("caption")).toBeVisible();
  await expect(table.locator("tbody tr").first()).toBeVisible();
  await page.getByTestId("stats-speed-toggle").click();
  await expect(page.getByTestId("stats-speed-chart")).toBeVisible();

  if (SHOTS !== undefined) {
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `${SHOTS}/stats-desktop-1440x900.png`,
      fullPage: true,
    });
  }

  await page.evaluate(
    (k) =>
      localStorage.setItem(
        k,
        JSON.stringify({ v: 1, tests: 1, badges: {}, last: { t: 1, wpm: 1 } }),
      ),
    PROGRESS,
  );
  await page.getByTestId("stats-reset").click();
  await expect(
    page.getByText(/^Delete your stats saved on this device\?/),
  ).toBeVisible();
  await page.getByRole("button", { name: "reset", exact: true }).click();
  await expect(page.getByTestId("stats-empty")).toBeVisible();
  await expect(page.getByText("your stats were reset")).toBeVisible();
  await expect(heading(page)).toBeFocused();
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
  expect(await stored(page, PROGRESS)).toBeNull();
  // reset keeps the keep stats choice
  expect(await stored(page, OPT_IN)).toBe("true");
  await expect(
    page
      .getByRole("group", { name: "keep stats on this device" })
      .getByRole("button", { name: "on" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("keep stats: off by default, on records, off stops and keeps data", async ({
  page,
}) => {
  await wordsTen(page);
  await page.goto(`/${ON}`);
  await waitForMt(page);
  await expect(page.locator("#words .word").first()).toBeVisible({
    timeout: 60_000,
  });
  // default off: the link still shows, but finishing a test stores nothing
  await finishWords10(page);
  expect(await stored(page, KEY)).toBeNull();
  expect(await stored(page, PROGRESS)).toBeNull();
  expect(await stored(page, OPT_IN)).toBeNull();
  const link = page.getByTestId("result-view-stats");
  await expect(link).toHaveText("view stats");
  await link.click();
  await expect(page).toHaveURL(/\/stats$/);
  await expect(page.getByTestId("stats-off-empty")).toHaveText(
    "stats are off. turn on keep stats on this device and the tests you finish here are saved on your device.",
  );
  await expect(page.getByTestId("stats-speed")).toHaveCount(0);
  const group = page.getByRole("group", { name: "keep stats on this device" });
  await expect(group.getByRole("button", { name: "off" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await stored(page, OPT_IN)).toBeNull();

  // switch on via /stats: the next test is recorded and shown
  await group.getByRole("button", { name: "on" }).click();
  await expect(group.getByRole("button", { name: "on" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await stored(page, OPT_IN)).toBe("true");
  await expect(page.getByTestId("stats-empty")).toBeVisible();
  await playWords10(page);
  expect(await storedResults(page)).toBe(1);
  await page.getByTestId("result-view-stats").click();
  const rows = page.getByTestId("stats-recent-row");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("words 10");

  // switch off: the old data stays, the next test isn't recorded
  await page
    .getByRole("group", { name: "keep stats on this device" })
    .getByRole("button", { name: "off" })
    .click();
  expect(await stored(page, OPT_IN)).toBe("false");
  await expect(page.getByTestId("stats-off-notice")).toHaveText(
    "stats are off. new tests aren't saved. your saved stats stay until you reset them.",
  );
  await expect(rows).toHaveCount(1);
  await playWords10(page);
  expect(await storedResults(page)).toBe(1);
  await page.getByTestId("result-view-stats").click();
  await expect(page.getByTestId("stats-recent-row")).toHaveCount(1);
  await expect(page.getByTestId("stats-off-notice")).toBeVisible();
});

test("settings: keep stats switch and reset (keeps the choice)", async ({
  page,
}) => {
  await page.goto(`/${ON}`);
  await waitForMt(page);
  await page.goto("/settings");
  await page.getByRole("tab", { name: "Gameplay" }).click();
  const setting = page.locator('[data-setting-key="personalStats"]');
  await expect(setting).toBeVisible({ timeout: 60_000 });
  await expect(setting).toContainText(
    "Keep your finished solo tests on this device for the Stats page.",
  );
  await expect(setting.getByRole("button", { name: "off" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await setting.getByRole("button", { name: "on" }).click();
  expect(await stored(page, OPT_IN)).toBe("true");

  await page.evaluate(
    (k) =>
      localStorage.setItem(
        k,
        JSON.stringify({ v: 1, results: [], pbs: {}, days: [], keys: {} }),
      ),
    KEY,
  );
  await setting.getByRole("button", { name: "reset my stats" }).click();
  await expect(
    page.getByText(/Your keep stats on this device choice stays as it is\.$/),
  ).toBeVisible();
  await page.getByRole("button", { name: "reset", exact: true }).click();
  await expect(page.getByText("your stats were reset")).toBeVisible();
  expect(await stored(page, KEY)).toBeNull();
  expect(await stored(page, PROGRESS)).toBeNull();
  expect(await stored(page, OPT_IN)).toBe("true");
});

test("?flags=none (flag off): /stats is a 404, no nav item, nothing stored", async ({
  page,
}) => {
  await wordsTen(page);
  await page.goto(`/${OFF}`);
  await expect(page.locator("#words .word").first()).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.locator('nav [data-nav-item="test"]')).toBeVisible();
  await expect(page.locator('[data-nav-item="stats"]')).toHaveCount(0);
  await finishWords10(page);
  await expect(page.getByTestId("result-view-stats")).toHaveCount(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
  expect(await stored(page, PROGRESS)).toBeNull();
  expect(await stored(page, OPT_IN)).toBeNull();

  await page.goto(`/stats${OFF}`);
  await expect(page.getByTestId("stats-page")).toHaveCount(0);
  await expect(page.locator("body")).toContainText(/404/);
});

test("default (no ?flags=): stats sits before settings and the nav fits at 320px and 390px", async ({
  page,
}) => {
  await page.goto(`/${ON}`);
  const stats = page.locator('nav [data-nav-item="stats"]');
  await expect(stats).toBeVisible({ timeout: 60_000 });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(100);
    // order: solo, multiplayer, leaderboard, guides, stats, settings
    const order = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("nav [data-nav-item]")]
        .filter((el) => el.offsetParent !== null)
        .map((el) => el.dataset["navItem"]),
    );
    const at = order.indexOf("stats");
    expect(order[at + 1], `${width}px`).toBe("settings");
    expect(order[at - 1], `${width}px`).toMatch(/^guides/);
    const bad = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      return [...document.querySelectorAll<HTMLElement>("nav [data-nav-item]")]
        .filter((el) => el.offsetParent !== null)
        .map((el) => ({
          item: el.dataset["navItem"],
          r: el.getBoundingClientRect(),
        }))
        .filter(({ r }) => r.right > vw + 0.5 || r.left < -0.5)
        .map(({ item }) => item);
    });
    expect(bad, `${width}px`).toEqual([]);
  }
});

// accounts-on build (VITE_FEATURE_ACCOUNTS=true) shows the login item, which
// at 320px was clipped (NAV-03) before the tighter gap. Skips on the default
// accounts-off dev server so the existing suite still runs as-is.
test("accounts on: nav items fit at 320–375 and 849–1100 with no horizontal scroll", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .locator("nav [data-nav-item]")
    .first()
    .waitFor({ timeout: 60_000 });
  test.skip(
    (await page.locator('nav [data-nav-item="login"]').count()) === 0,
    "needs VITE_FEATURE_ACCOUNTS=true so the login item is in the nav",
  );
  await expect(page.locator('nav [data-nav-item="stats"]')).toBeVisible();
  for (const width of [320, 360, 375, 849, 906, 1010, 1100]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(100);
    const result = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const items = [
        ...document.querySelectorAll<HTMLElement>("nav [data-nav-item]"),
      ]
        .filter((el) => el.offsetParent !== null)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { item: el.dataset["navItem"], left: r.left, right: r.right };
        });
      return {
        vw,
        items,
        clipped: items.filter((i) => i.right > vw + 0.5 || i.left < -0.5),
        scrollWidth: Math.max(
          document.documentElement.scrollWidth,
          document.body.scrollWidth,
        ),
      };
    });
    expect(result.clipped, `${width}px`).toEqual([]);
    expect(result.scrollWidth, `${width}px`).toBeLessThanOrEqual(
      result.vw + 0.5,
    );
    if (width >= 849) {
      const lastRight = Math.max(...result.items.map((i) => i.right));
      expect(result.vw - lastRight, `${width}px slack`).toBeGreaterThanOrEqual(
        38.9,
      );
    }
    if (width === 320) {
      const login = result.items.find((i) => i.item === "login");
      expect(login, "login item present at 320").toBeTruthy();
      expect(login?.right, "login right edge inside 320").toBeLessThanOrEqual(
        320.5,
      );
    }
  }
});

test("axe: no serious or critical issues, desktop and mobile", async ({
  page,
}) => {
  await openSeeded(page);
  await page.waitForTimeout(500);
  expect(await seriousAxe(page)).toEqual([]);
  await page.getByTestId("stats-speed-toggle").click();
  expect(await seriousAxe(page)).toEqual([]);
  await page.getByTestId("stats-speed-toggle").click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  expect(await seriousAxe(page)).toEqual([]);
  // single column: no sideways page scroll
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  // tap targets on the page are at least 44px tall
  const small = await page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        '[data-testid="stats-page"] button, [data-testid="stats-page"] a',
      ),
    ]
      .filter((el) => el.offsetParent !== null)
      .filter((el) => el.getBoundingClientRect().height < 44)
      .map((el) => el.textContent?.trim() ?? el.outerHTML.slice(0, 60)),
  );
  expect(small).toEqual([]);

  if (SHOTS !== undefined) {
    await page.screenshot({
      path: `${SHOTS}/stats-mobile-390x844.png`,
      fullPage: true,
    });
  }
});

test("axe: keep stats off state, desktop and mobile", async ({ page }) => {
  await page.goto(`/${ON}`);
  await waitForMt(page);
  await page.goto("/stats");
  await expect(page.getByTestId("stats-off-empty")).toBeVisible({
    timeout: 60_000,
  });
  await page.waitForTimeout(500);
  expect(await seriousAxe(page)).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  expect(await seriousAxe(page)).toEqual([]);
  const small = await page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        '[data-testid="stats-page"] button',
      ),
    ]
      .filter((el) => el.getBoundingClientRect().height < 44)
      .map((el) => el.textContent?.trim()),
  );
  expect(small).toEqual([]);
  expect(await stored(page, OPT_IN)).toBeNull();
});

test("kids guide, then a test in the same tab: nothing recorded", async ({
  page,
}) => {
  await wordsTen(page);
  await page.goto(`/${ON}`);
  await waitForMt(page);
  // even with keep stats on
  await page.evaluate((k) => localStorage.setItem(k, "true"), OPT_IN);
  await page.goto("/guide/teaching-kids-to-type");
  await expect(page.locator("h1")).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("puggie-kids-flow")),
  ).toBe("1");

  await page.goto("/");
  await waitForMt(page);
  await expect(page.locator("#words .word").first()).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.locator('[data-nav-item="stats"]')).toHaveCount(0);
  await finishWords10(page);
  await expect(page.getByTestId("result-view-stats")).toHaveCount(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
  expect(await stored(page, PROGRESS)).toBeNull();
});

/** WCAG contrast of a node's text against the first opaque background up the tree */
async function contrastOf(locator: Locator): Promise<number> {
  return locator.evaluate((el) => {
    const parse = (c: string): number[] =>
      (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r = 0, g = 0, b = 0]: number[]): number => {
      const ch = (v: number): number => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
    };
    let bgEl: Element | null = el;
    let bg = [0, 0, 0, 0];
    while (bgEl !== null) {
      bg = parse(getComputedStyle(bgEl).backgroundColor);
      if (bg.length === 3 || (bg[3] ?? 0) > 0.99) break;
      bgEl = bgEl.parentElement;
    }
    const fg = lum(parse(getComputedStyle(el).color));
    const back = lum(bg);
    return (Math.max(fg, back) + 0.05) / (Math.min(fg, back) + 0.05);
  });
}

for (const theme of ["puggie_dark", "puggie_light"]) {
  test(`weak keys: contrast and axe in ${theme}`, async ({ page }) => {
    await page.addInitScript((t) => {
      localStorage.setItem("config", JSON.stringify({ theme: t }));
    }, theme);
    await openSeeded(page);
    await page.waitForTimeout(500);
    const key = page.getByTestId("stats-weak-keys").locator("li").first();
    const kbd = key.locator("kbd");
    await expect(kbd).toBeVisible();
    // no global kbd chip behind the key (A11Y-KBD01)
    expect(
      await kbd.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
    expect(await contrastOf(kbd)).toBeGreaterThanOrEqual(4.5);
    // "% missed" (A11Y-MISS01)
    expect(await contrastOf(key.locator("span"))).toBeGreaterThanOrEqual(4.5);
    expect(await seriousAxe(page)).toEqual([]);
    if (SHOTS !== undefined) {
      await page.getByTestId("stats-weak-keys").screenshot({
        path: `${SHOTS}/weak-keys-${theme}.png`,
      });
    }
  });
}
