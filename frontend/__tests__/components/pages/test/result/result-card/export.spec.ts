import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notices = vi.hoisted(() => ({
  notice: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));
vi.mock("../../../../../../src/ts/states/notifications", () => ({
  showNoticeNotification: notices.notice,
  showErrorNotification: notices.error,
  showSuccessNotification: notices.success,
}));

import {
  canShareCard,
  copyCard,
  createObjectUrlSlot,
  downloadCard,
  shareCard,
} from "../../../../../../src/ts/components/pages/test/result/result-card/export";

const blob = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" });
const file = new File([blob], "puggietype-result-x.png", { type: "image/png" });
const caption = "72 WPM • 97% acc • time 30 on puggietype.com";

class FakeClipboardItem {
  items: Record<string, Blob>;
  constructor(items: Record<string, Blob>) {
    this.items = items;
  }
}

describe("result card export", () => {
  let created: string[];
  let revoked: string[];

  beforeEach(() => {
    created = [];
    revoked = [];
    let n = 0;
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
      const url = `blob:card-${n++}`;
      created.push(url);
      return url;
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation((url: string) => {
      revoked.push(url);
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    for (const fn of Object.values(notices)) fn.mockReset();
  });

  it("canShareCard: true only when canShare accepts the PNG file", () => {
    const canShare = vi.fn(() => true);
    vi.stubGlobal("navigator", { share: vi.fn(), canShare });
    expect(canShareCard(file)).toBe(true);
    expect(canShare).toHaveBeenCalledWith({ files: [file] });

    canShare.mockReturnValue(false);
    expect(canShareCard(file)).toBe(false);

    vi.stubGlobal("navigator", { share: vi.fn() });
    expect(canShareCard(file)).toBe(false);

    vi.stubGlobal("navigator", {
      share: vi.fn(),
      canShare: () => {
        throw new Error("nope");
      },
    });
    expect(canShareCard(file)).toBe(false);
  });

  it("share passes the file and caption, and no url", async () => {
    const share = vi.fn(async (_data: ShareData) => undefined);
    vi.stubGlobal("navigator", { share });
    await expect(shareCard({ blob, file, caption })).resolves.toBe("shared");
    expect(share).toHaveBeenCalledTimes(1);
    const data = share.mock.calls[0]?.[0] ?? {};
    expect(Object.keys(data).sort()).toEqual(["files", "text"]);
    expect(data.files).toEqual([file]);
    expect(data.text).toBe(caption);
    expect(data).not.toHaveProperty("url");
    expect(data.text).not.toMatch(/https?:|\?|@|#|utm|verified|official/i);
    expect(created).toEqual([]);
  });

  it("a cancelled share does nothing else", async () => {
    vi.stubGlobal("navigator", {
      share: vi.fn(async () => {
        throw new DOMException("cancelled", "AbortError");
      }),
    });
    await expect(shareCard({ blob, file, caption })).resolves.toBe("cancelled");
    expect(created).toEqual([]);
    expect(notices.notice).not.toHaveBeenCalled();
  });

  it("a failed share says so and downloads the card instead (URL revoked)", async () => {
    vi.stubGlobal("navigator", {
      share: vi.fn(async () => {
        throw new TypeError("not allowed");
      }),
    });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    await expect(shareCard({ blob, file, caption })).resolves.toBe("failed");
    expect(notices.notice).toHaveBeenCalled();
    expect(click).toHaveBeenCalledTimes(1);
    expect(created).toHaveLength(1);
    expect(revoked).toEqual(created);
  });

  it("download revokes its object URL and uses the result filename", () => {
    let filename = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      filename = this.download;
    });
    downloadCard({ blob });
    expect(created).toHaveLength(1);
    expect(revoked).toEqual(created);
    expect(filename).toMatch(
      /^puggietype-result-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z\.png$/,
    );
  });

  it("a failed copy points to Download/Share and opens no tab", async () => {
    const open = vi.fn();
    vi.stubGlobal("open", open);
    vi.stubGlobal("ClipboardItem", FakeClipboardItem);
    vi.stubGlobal("navigator", {
      userAgent: "Chrome",
      clipboard: {
        write: vi.fn(async () => {
          throw new Error("denied");
        }),
      },
    });
    await expect(copyCard({ blob })).resolves.toBe(false);
    expect(open).not.toHaveBeenCalled();
    expect(created).toEqual([]);
    expect(notices.notice).toHaveBeenCalledWith(
      "Could not copy result card to clipboard. Use Download or Share instead.",
      expect.anything(),
    );
  });

  it("a successful copy says so", async () => {
    vi.stubGlobal("ClipboardItem", FakeClipboardItem);
    vi.stubGlobal("navigator", {
      userAgent: "Chrome",
      clipboard: { write: vi.fn(async () => undefined) },
    });
    await expect(copyCard({ blob })).resolves.toBe(true);
    expect(notices.success).toHaveBeenCalledWith(
      "Copied result card to clipboard",
      expect.anything(),
    );
  });

  it("the preview URL slot revokes the old URL on update and on close", () => {
    const slot = createObjectUrlSlot();
    const first = slot.set(blob);
    const second = slot.set(blob);
    expect(revoked).toEqual([first]);
    slot.revoke();
    expect(revoked).toEqual([first, second]);
    slot.revoke();
    expect(revoked).toEqual([first, second]);
    expect(created).toEqual([first, second]);
  });
});
