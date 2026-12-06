import { render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { standalone } = vi.hoisted(() => ({ standalone: { value: true } }));

vi.mock("../../../../src/ts/utils/env", () => ({
  isStandalone: () => standalone.value,
  isDevEnvironment: () => false,
}));
const stats = vi.hoisted(() => ({ enabled: false }));
vi.mock("../../../../src/ts/stats/enabled", () => ({
  statsEnabled: () => stats.enabled,
}));
vi.mock("../../../../src/ts/multiplayer/flags", () => ({
  MULTIPLAYER_ENABLED: true,
}));
vi.mock("../../../../src/ts/states/test", () => ({
  getFocus: () => false,
}));
vi.mock("../../../../src/ts/states/snapshot", () => ({
  getSnapshot: () => undefined,
}));
vi.mock("../../../../src/ts/collections/connections", () => ({
  usePendingConnectionsQuery: () => () => [],
}));
vi.mock("@tanstack/solid-query", () => ({
  useQuery: () => ({ data: undefined }),
}));
vi.mock("../../../../src/ts/queries/server-configuration", () => ({
  getServerConfigurationQueryOptions: () => ({}),
}));
vi.mock("../../../../src/ts/queries/prefetch", () => ({
  prefetchLeaderboardPage: vi.fn(),
}));
vi.mock("../../../../src/ts/components/layout/header/AccountMenu", () => ({
  AccountMenu: () => null,
}));
vi.mock("../../../../src/ts/components/layout/header/AccountXpBar", () => ({
  AccountXpBar: () => null,
}));

import { Nav } from "../../../../src/ts/components/layout/header/Nav";
import { setServerFeatures } from "../../../../src/ts/multiplayer/store";
import { setActivePage } from "../../../../src/ts/states/core";

describe("Nav", () => {
  beforeEach(() => {
    standalone.value = true;
    setActivePage("test");
  });
  afterEach(() => {
    setActivePage("loading");
    setServerFeatures(undefined);
    vi.unstubAllGlobals();
  });

  it("accounts off: no sign-in button", () => {
    const { container } = render(() => <Nav />);
    expect(container.querySelector('[data-nav-item="login"]')).toBe(null);
  });

  it("accounts on (standalone): sign-in button is the last nav item", () => {
    vi.stubGlobal("__FEATURE_ACCOUNTS__", true);
    const { container } = render(() => <Nav />);
    const nav = container.querySelector("nav");
    expect(nav?.lastElementChild?.getAttribute("data-nav-item")).toBe("login");
    expect(nav?.lastElementChild?.getAttribute("href")).toBe("/login");
  });

  it("accounts on with a backend: no extra sign-in button", () => {
    standalone.value = false;
    const logins = (): number =>
      render(() => <Nav />).container.querySelectorAll(
        '[data-nav-item="login"]',
      ).length;
    const off = logins();
    vi.stubGlobal("__FEATURE_ACCOUNTS__", true);
    expect(logins()).toBe(off);
  });

  const item = (container: HTMLElement, name: string): HTMLElement => {
    const el = container.querySelector<HTMLElement>(
      `[data-nav-item="${name}"]`,
    );
    if (el === null) throw new Error(`no nav item ${name}`);
    return el;
  };

  const classesOf = (el: Element): string[] =>
    (el.getAttribute("class") ?? "").split(/\s+/);

  /** label text visible below 1100px / from 1100px up, read off the label classes */
  const visibleLabels = (el: HTMLElement): { small: string; large: string } => {
    const spans = [...el.querySelectorAll(":scope > span")];
    const pick = (hiddenClass: string): string =>
      spans
        .filter((s) => !classesOf(s).includes(hiddenClass))
        .map((s) => s.textContent?.trim())
        .join(" ");
    return { small: pick("hidden"), large: pick("min-[1100px]:hidden") };
  };

  it("shows icon + visible label for each item, without balloons", () => {
    const { container } = render(() => <Nav />);
    const expected: [string, string, string][] = [
      ["test", "solo", "/"],
      ["race", "multiplayer", "/race"],
      ["guides", "guides", "/guide/"],
      ["settings", "settings", "/settings"],
    ];
    for (const [navItem, label, href] of expected) {
      const el = item(container, navItem);
      expect(el.tagName).toBe("A");
      expect(el.getAttribute("href")).toBe(href);
      expect(visibleLabels(el).large).toBe(label);
      expect(el.hasAttribute("aria-label")).toBe(false);
      expect(el.hasAttribute("aria-balloon")).toBe(false);
      expect(el.querySelector("i.fa-fw")).not.toBeNull();
    }
    expect(item(container, "race").dataset["testid"]).toBe("nav-race");
    expect(item(container, "test").hasAttribute("data-app-path")).toBe(false);
  });

  it("guides: plain same-tab link to the static guides index", () => {
    // /guide/ is a static page, not an app route: no router, full page load
    for (const backend of [false, true]) {
      standalone.value = !backend;
      const { container, unmount } = render(() => <Nav />);
      expect(container.querySelector('[data-nav-item="about"]')).toBe(null);
      const el = item(container, "guides");
      expect(el.getAttribute("href")).toBe("/guide/");
      expect(el.hasAttribute("router-link")).toBe(false);
      expect(el.hasAttribute("data-app-path")).toBe(false);
      expect(el.hasAttribute("target")).toBe(false);
      expect(el.hasAttribute("rel")).toBe(false);
      expect(el.querySelector("i.fa-book.fa-fw")).not.toBeNull();
      unmount();
    }
  });

  it("steam: guides keeps the in-app about page (no static pages there)", () => {
    vi.stubGlobal("__PLATFORM__", "steam");
    const { container } = render(() => <Nav />);
    expect(container.querySelector('[data-nav-item="guides"]')).toBe(null);
    const el = item(container, "about");
    expect(el.getAttribute("href")).toBe("/guide/about");
    expect(el.dataset["appPath"]).toBe("/about");
    expect(el.hasAttribute("router-link")).toBe(true);
    expect(el.hasAttribute("target")).toBe(false);
    expect(visibleLabels(el).large).toBe("guides");
    expect(el.querySelector("i.fa-book")).not.toBeNull();
  });

  it("never hides a label on small screens; short labels below 1100px", () => {
    const expected: [string, string, string][] = [
      ["test", "solo", "solo"],
      ["race", "multi", "multiplayer"],
      ["leaderboards", "ranks", "leaderboard"],
      ["guides", "guides", "guides"],
      ["settings", "settings", "settings"],
    ];
    const { container } = render(() => <Nav />);
    for (const [navItem, small, large] of expected) {
      const el = item(container, navItem);
      expect(visibleLabels(el)).toEqual({ small, large });
      // stacked icon over short label below 1100px, side by side from 1100px up
      expect(classesOf(el)).toEqual(
        expect.arrayContaining(["flex-col", "min-[1100px]:flex-row"]),
      );
    }
  });

  it("with a backend: leaderboard label is never hidden either", () => {
    standalone.value = false;
    const { container } = render(() => <Nav />);
    expect(visibleLabels(item(container, "leaderboards"))).toEqual({
      small: "ranks",
      large: "leaderboard",
    });
  });

  it("marks the active page with aria-current", () => {
    const { container } = render(() => <Nav />);
    expect(item(container, "test").getAttribute("aria-current")).toBe("page");
    expect(item(container, "race").hasAttribute("aria-current")).toBe(false);

    setActivePage("race");
    expect(item(container, "test").hasAttribute("aria-current")).toBe(false);
    expect(item(container, "race").getAttribute("aria-current")).toBe("page");
  });

  it("standalone, features not loaded yet: leaderboard is a link", () => {
    const { container } = render(() => <Nav />);
    expect(container.querySelector('[data-nav-item="leaderboards-soon"]')).toBe(
      null,
    );
    const el = item(container, "leaderboards");
    expect(el.tagName).toBe("A");
    expect(el.getAttribute("href")).toBe("/leaderboards");
    expect(el.hasAttribute("aria-disabled")).toBe(false);
  });

  it("standalone, server reports leaderboards off: disabled, unfocusable placeholder", () => {
    setServerFeatures({
      characterSelect: false,
      openRooms: false,
      quickMatch: false,
      report: false,
      leaderboards: false,
    });
    const { container } = render(() => <Nav />);
    expect(container.querySelector('[data-nav-item="leaderboards"]')).toBe(
      null,
    );
    const el = item(container, "leaderboards-soon");
    expect(el.tagName).toBe("SPAN");
    expect(el.hasAttribute("href")).toBe(false);
    expect(el.hasAttribute("tabindex")).toBe(false);
    expect(el.getAttribute("aria-disabled")).toBe("true");
    expect(el.hasAttribute("aria-label")).toBe(false);
    expect(el.hasAttribute("title")).toBe(false);
    expect(el.textContent).toContain("leaderboard");
    expect(el.textContent).not.toContain("soon");
  });

  it("standalone: leaderboard is a link when the server enables it", () => {
    setServerFeatures({
      characterSelect: false,
      openRooms: false,
      quickMatch: false,
      report: false,
      leaderboards: true,
    });
    const { container } = render(() => <Nav />);
    expect(container.querySelector('[data-nav-item="leaderboards-soon"]')).toBe(
      null,
    );
    expect(item(container, "leaderboards").getAttribute("href")).toBe(
      "/leaderboards",
    );
  });

  it("with a backend: leaderboard is a link", () => {
    standalone.value = false;
    const { container } = render(() => <Nav />);
    expect(container.querySelector('[data-nav-item="leaderboards-soon"]')).toBe(
      null,
    );
    const el = item(container, "leaderboards");
    expect(el.getAttribute("href")).toBe("/leaderboards");
    expect(el.hasAttribute("aria-label")).toBe(false);
    expect(visibleLabels(el).large).toBe("leaderboard");
  });

  it("stats: only with personalStats on, directly before settings", () => {
    expect(
      render(() => <Nav />).container.querySelector('[data-nav-item="stats"]'),
    ).toBe(null);
    stats.enabled = true;
    const { container } = render(() => <Nav />);
    const el = item(container, "stats");
    expect(el.getAttribute("href")).toBe("/stats");
    expect(el.hasAttribute("router-link")).toBe(true);
    expect(el.dataset["testid"]).toBe("nav-stats");
    expect(visibleLabels(el)).toEqual({ small: "stats", large: "stats" });
    expect(el.querySelector("i.fa-chart-line")).not.toBeNull();
    expect(el.nextElementSibling).toBe(item(container, "settings"));
    expect(item(container, "guides").nextElementSibling).toBe(el);
    stats.enabled = false;
  });
});
