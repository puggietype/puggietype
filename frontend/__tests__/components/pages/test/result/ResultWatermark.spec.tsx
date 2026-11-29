import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../../src/ts/states/core", () => ({
  getIsScreenshotting: () => true,
}));
vi.mock("../../../../../src/ts/states/snapshot", () => ({
  getSnapshot: () => ({ name: "Jane Real", email: "jane@example.com" }),
}));

import { ResultWatermark } from "../../../../../src/ts/components/pages/test/result/ResultWatermark";

describe("ResultWatermark", () => {
  afterEach(() => cleanup());

  it("shows the date and site mark but never the snapshot name", () => {
    const { getByTestId } = render(() => <ResultWatermark />);
    const mark = getByTestId("result-watermark");
    expect(mark).toHaveTextContent("puggietype");
    expect(mark.textContent).toMatch(/\d{2} \w{3} \d{4} \d{2}:\d{2}/);
    expect(mark.textContent).not.toContain("Jane Real");
    expect(mark.textContent).not.toContain("jane@example.com");
  });
});
