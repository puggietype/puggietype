import { render } from "@solidjs/testing-library";
import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ dev: false }));

vi.mock("../../../../src/ts/utils/env", () => ({
  isDevEnvironment: () => env.dev,
}));
vi.mock("../../../../src/ts/states/test", () => ({
  getFocus: () => false,
}));

import { Logo } from "../../../../src/ts/components/layout/header/Logo";

function renderLogo(): { visible: string; label: string } {
  const { container } = render(() => <Logo />);
  const link = container.querySelector("[data-ui-element='logo']");
  const subtext = container.querySelector("[data-ui-element='logoSubtext']");
  expect(link).not.toBeNull();
  const label = link?.getAttribute("aria-label") ?? "";
  // accessible name must contain the visible tagline (WCAG 2.5.3)
  expect(label).toContain(subtext?.textContent ?? "<missing>");
  const visible = link?.textContent?.replace(/\s+/g, " ").trim() ?? "";
  // label-content-name-mismatch: name must start with the visible text
  expect(label.startsWith(visible)).toBe(true);
  return { visible, label };
}

describe("Logo", () => {
  beforeEach(() => {
    env.dev = false;
  });

  it("production: accessible name is the visible tagline + wordmark", () => {
    const { visible, label } = renderLogo();
    expect(visible).toBe("type fast. stay cute. puggietype");
    expect(label).toBe("type fast. stay cute. puggietype home");
  });

  it("dev: accessible name follows the localhost tagline", () => {
    env.dev = true;
    const { visible, label } = renderLogo();
    expect(visible).toBe("localhost puggietype");
    expect(label).toBe("localhost puggietype home");
  });
});
