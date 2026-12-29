import { expect, test, type Page } from "@playwright/test";

import { skipNgrokWarning } from "./tunnel";

// Standalone build, landing on the solo page (/): it never calls connect(), so
// server features stay unknown. The leaderboard nav item must still be a real
// link to /leaderboards (which handles the age gate itself), not the inert
// placeholder kept for "server reported leaderboards off".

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

async function openSolo(page: Page): Promise<void> {
  await page.goto("/");
  await page.locator("#words .word").first().waitFor({ timeout: 60_000 });
}

async function clickLeaderboard(page: Page): Promise<void> {
  const nav = page.locator("header nav");
  await expect(nav.locator('[data-nav-item="leaderboards-soon"]')).toHaveCount(
    0,
  );
  const link = nav.locator('[data-nav-item="leaderboards"]');
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/leaderboards");
  await expect(link).not.toHaveAttribute("aria-disabled", "true");
  await link.click();
  await expect(page).toHaveURL(/\/leaderboards$/);
  await expect(page.locator("#page404:visible")).toHaveCount(0);
}

test("solo page: leaderboard nav item is a link that navigates", async ({
  page,
}) => {
  await openSolo(page);
  await clickLeaderboard(page);
  await expect(
    page
      .getByTestId("lb-age-confirm")
      .or(page.getByTestId("lb-unavailable"))
      .first(),
  ).toBeVisible({ timeout: 30_000 });
});

test("solo page, age already confirmed: the click still navigates", async ({
  context,
  page,
}) => {
  await context.addInitScript(() => {
    localStorage.setItem("puggie-mp-age-confirmed", "true");
  });
  await openSolo(page);
  await clickLeaderboard(page);
  await expect(page.getByTestId("lb-age-confirm")).toHaveCount(0);
});
