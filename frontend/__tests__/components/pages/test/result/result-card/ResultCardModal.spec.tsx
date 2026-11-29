import { cleanup, render, waitFor } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  available: false,
  payload: vi.fn(),
  create: vi.fn(),
}));
vi.mock(
  "../../../../../../src/ts/components/pages/test/result/result-card/availability",
  () => ({ resultCardAvailable: () => fake.available }),
);
vi.mock(
  "../../../../../../src/ts/components/pages/test/result/result-card/export",
  () => ({
    createObjectUrlSlot: () => ({ set: () => "blob:card", revoke: vi.fn() }),
    createResultCard: fake.create,
    currentCardPayload: fake.payload,
    canShareCard: () => false,
    shareCard: vi.fn(),
    downloadCard: vi.fn(),
    copyCard: vi.fn(),
  }),
);
vi.mock("../../../../../../src/ts/accounts/state", () => ({
  getAccountUser: () => null,
}));

import { ResultCardModal } from "../../../../../../src/ts/components/pages/test/result/result-card/ResultCardModal";
import {
  hideModal,
  isModalOpen,
  showModal,
} from "../../../../../../src/ts/states/modals";

describe("ResultCardModal", () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.show = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
  });

  afterEach(() => {
    hideModal("ResultCard");
    cleanup();
    fake.available = false;
    fake.payload.mockReset();
    fake.create.mockReset();
  });

  it("doesn't open an empty shell when no card is offered", async () => {
    render(() => <ResultCardModal />);
    showModal("ResultCard");
    await waitFor(() => expect(isModalOpen("ResultCard")).toBe(false));
    await new Promise((r) => setTimeout(r, 0));
    expect(HTMLDialogElement.prototype.showModal).not.toHaveBeenCalled();
    expect(fake.payload).not.toHaveBeenCalled();
    expect(fake.create).not.toHaveBeenCalled();
    expect(document.getElementById("ResultCardModal")?.style.display).toBe(
      "none",
    );
    const title = document.getElementById("resultCardTitle");
    if (title !== null) expect(title).not.toBeVisible();
    expect(document.body).not.toHaveTextContent("Could not make the card.");
  });

  it("opens and makes the card when one is offered", async () => {
    fake.available = true;
    const payload = { wpm: 72 };
    fake.payload.mockReturnValue(payload);
    fake.create.mockResolvedValue({
      blob: new Blob(),
      file: new File([], "x.png", { type: "image/png" }),
      caption: "",
      alt: "card",
      payload,
    });
    render(() => <ResultCardModal />);
    showModal("ResultCard");
    await waitFor(() =>
      expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled(),
    );
    expect(isModalOpen("ResultCard")).toBe(true);
    expect(fake.create).toHaveBeenCalledWith(payload);
    expect(document.getElementById("ResultCardModal")?.style.display).toBe("");
    expect(document.getElementById("resultCardTitle")).toHaveTextContent(
      "Result card",
    );
  });
});
