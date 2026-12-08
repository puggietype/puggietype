import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

const { getIsScreenshotting } = vi.hoisted(() => ({
  getIsScreenshotting: vi.fn(() => false),
}));
vi.mock("../../../../../src/ts/states/core", () => ({ getIsScreenshotting }));

import {
  getResultGuideTip,
  ResultGuidePrompt,
} from "../../../../../src/ts/components/pages/test/result/ResultGuidePrompt";

describe("getResultGuideTip", () => {
  it("points to the accuracy guide below 95%", () => {
    expect(getResultGuideTip(94.99).href).toBe("/guide/improve-accuracy");
    expect(getResultGuideTip(50).href).toBe("/guide/improve-accuracy");
  });
  it("points to the practice plan from 95%", () => {
    expect(getResultGuideTip(95).href).toBe("/guide/type-faster");
    expect(getResultGuideTip(100).href).toBe("/guide/type-faster");
  });
});

describe("ResultGuidePrompt", () => {
  afterEach(() => {
    cleanup();
    getIsScreenshotting.mockReturnValue(false);
  });

  it("renders the tip link and the wpm/accuracy link in one line", () => {
    const { container } = render(() => <ResultGuidePrompt acc={98} />);
    expect(container.querySelectorAll("p")).toHaveLength(1);
    const links = container.querySelectorAll("p a");
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "/guide/type-faster");
    expect(links[0]).toHaveTextContent("practice plan for typing faster");
    expect(links[1]).toHaveAttribute("href", "/guide/wpm-accuracy");
    // the full stop is inside the link, so it can't wrap onto its own line
    expect(links[1]?.textContent).toBe(
      "See how WPM and accuracy are worked out.",
    );
    expect(container.textContent).toBe(
      "Want to get faster? Our guide has a practice plan for typing faster. See how WPM and accuracy are worked out.",
    );
  });

  it("keeps the wpm/accuracy link below 95% too", () => {
    const { container } = render(() => <ResultGuidePrompt acc={80} />);
    const hrefs = [...container.querySelectorAll("a")].map((a) =>
      a.getAttribute("href"),
    );
    expect(hrefs).toEqual(["/guide/improve-accuracy", "/guide/wpm-accuracy"]);
  });

  it("is left out of screenshots", () => {
    getIsScreenshotting.mockReturnValue(true);
    const { container } = render(() => <ResultGuidePrompt acc={80} />);
    expect(container.querySelector("a")).toBeNull();
  });
});
