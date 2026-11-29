import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

const exp = vi.hoisted(() => ({
  canShare: false,
  share: vi.fn(),
  download: vi.fn(),
  copy: vi.fn(),
}));
vi.mock(
  "../../../../../../src/ts/components/pages/test/result/result-card/export",
  () => ({
    canShareCard: () => exp.canShare,
    shareCard: exp.share,
    downloadCard: exp.download,
    copyCard: exp.copy,
  }),
);

import type { ResultCard } from "../../../../../../src/ts/components/pages/test/result/result-card/export";

import { ResultCardActions } from "../../../../../../src/ts/components/pages/test/result/result-card/ResultCardActions";

const card = {
  blob: new Blob(),
  file: new File([], "x.png", { type: "image/png" }),
  caption: "72 WPM • 97% acc • time 30 on puggietype.com",
  alt: "",
  payload: {},
} as unknown as ResultCard;

describe("ResultCardActions", () => {
  afterEach(() => {
    cleanup();
    exp.canShare = false;
    for (const fn of [exp.share, exp.download, exp.copy]) fn.mockReset();
  });

  it("no Share button when canShare is false; Download and Copy have labels", () => {
    const { queryByTestId, getByTestId } = render(() => (
      <ResultCardActions card={card} />
    ));
    expect(queryByTestId("result-card-share")).toBeNull();
    expect(getByTestId("result-card-download")).toHaveTextContent("Download");
    expect(getByTestId("result-card-copy")).toHaveTextContent("Copy image");
  });

  it("Share button (labelled, first) only when canShare is true", () => {
    exp.canShare = true;
    const { getByTestId, container } = render(() => (
      <ResultCardActions card={card} />
    ));
    const share = getByTestId("result-card-share");
    expect(share).toHaveTextContent("Share");
    expect(container.querySelector("button")).toBe(share);
    fireEvent.click(share);
    expect(exp.share).toHaveBeenCalledWith(card);
  });

  it("Download and Copy call their actions", () => {
    const { getByTestId } = render(() => <ResultCardActions card={card} />);
    fireEvent.click(getByTestId("result-card-download"));
    fireEvent.click(getByTestId("result-card-copy"));
    expect(exp.download).toHaveBeenCalledWith(card);
    expect(exp.copy).toHaveBeenCalledWith(card);
  });

  it("no card yet: Download and Copy disabled, no Share", () => {
    exp.canShare = true;
    const { getByTestId, queryByTestId } = render(() => (
      <ResultCardActions card={null} />
    ));
    expect(queryByTestId("result-card-share")).toBeNull();
    expect(getByTestId("result-card-download")).toBeDisabled();
    expect(getByTestId("result-card-copy")).toBeDisabled();
  });
});
