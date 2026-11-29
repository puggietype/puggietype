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

const card = vi.hoisted(() => ({
  available: true,
  png: new Uint8Array(),
  render: vi.fn(),
}));
vi.mock(
  "../../../../../../src/ts/components/pages/test/result/result-card/availability",
  () => ({ resultCardAvailable: () => card.available }),
);
// the canvas hands back card.png, as a browser's toBlob would
vi.mock(
  "../../../../../../src/ts/components/pages/test/result/result-card/render",
  () => ({
    loadCardDog: async () => undefined,
    loadCardFont: async () => undefined,
    renderResultCardCanvas: (...args: unknown[]) => {
      card.render(...args);
      return {
        toBlob: (done: (b: Blob | null) => void) =>
          done(new Blob([card.png], { type: "image/png" })),
      };
    },
  }),
);

import type { CompletedResult } from "../../../../../../src/ts/states/test";

import {
  canShareCard,
  copyCard,
  createObjectUrlSlot,
  createResultCard,
  currentCardPayload,
  downloadCard,
  runCardCommand,
  shareCard,
} from "../../../../../../src/ts/components/pages/test/result/result-card/export";
import { setLastResult } from "../../../../../../src/ts/states/test";

const blob = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" });
const file = new File([blob], "puggietype-result-x.png", { type: "image/png" });
const caption = "72 WPM • 97% acc • time 30 on puggietype.com";

/** a chunk with a dummy CRC */
function chunk(type: string, data: number[]): number[] {
  const len = data.length;
  return [
    (len >>> 24) & 0xff,
    (len >>> 16) & 0xff,
    (len >>> 8) & 0xff,
    len & 0xff,
    ...[...type].map((c) => c.charCodeAt(0)),
    ...data,
    0,
    0,
    0,
    0,
  ];
}

async function chunkTypes(b: Blob): Promise<string[]> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const types: string[] = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    types.push(String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)));
    offset += 12 + view.getUint32(offset);
  }
  return types;
}

const dirtyPng = new Uint8Array([
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
  ...chunk("IHDR", new Array(13).fill(1)),
  ...chunk(
    "tEXt",
    [..."Author\0Jane Real"].map((c) => c.charCodeAt(0)),
  ),
  ...chunk("pHYs", new Array(9).fill(2)),
  ...chunk("IDAT", [1, 2, 3, 4]),
  ...chunk("zzZz", [5]),
  ...chunk("IEND", []),
]);

const result = {
  wpm: 72,
  rawWpm: 80,
  acc: 97,
  mode: "time",
  mode2: "30",
  punctuation: false,
  numbers: false,
  language: "english",
  timestamp: new Date(2026, 10, 28, 12).getTime(),
} as unknown as CompletedResult;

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

  describe("making a card", () => {
    beforeEach(() => {
      card.available = true;
      card.png = dirtyPng;
      setLastResult(result);
    });
    afterEach(() => {
      card.render.mockReset();
      setLastResult(null);
    });

    it("createResultCard strips the canvas PNG to the allow-listed chunks", async () => {
      const payload = currentCardPayload(false);
      if (payload === null) throw new Error("no payload");
      const made = await createResultCard(payload);
      if (made === null) throw new Error("no card");
      expect(card.render).toHaveBeenCalledTimes(1);
      expect(await chunkTypes(made.blob)).toEqual(["IHDR", "IDAT", "IEND"]);
      expect(await chunkTypes(made.file)).toEqual(["IHDR", "IDAT", "IEND"]);
      expect(await made.file.text()).not.toContain("Jane Real");
    });

    it("runCardCommand downloads the card when one is offered", async () => {
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(() => undefined);
      await runCardCommand("download");
      expect(card.render).toHaveBeenCalledTimes(1);
      expect(click).toHaveBeenCalledTimes(1);
    });

    for (const action of ["copy", "download"] as const) {
      it(`runCardCommand("${action}") makes nothing when no card is offered`, async () => {
        card.available = false;
        const click = vi
          .spyOn(HTMLAnchorElement.prototype, "click")
          .mockImplementation(() => undefined);
        const write = vi.fn(async () => undefined);
        vi.stubGlobal("ClipboardItem", FakeClipboardItem);
        vi.stubGlobal("navigator", {
          userAgent: "Chrome",
          clipboard: { write },
        });
        await runCardCommand(action);
        expect(card.render).not.toHaveBeenCalled();
        expect(click).not.toHaveBeenCalled();
        expect(write).not.toHaveBeenCalled();
        expect(created).toEqual([]);
        // bails before looking for a payload (no "no result" error either)
        expect(notices.error).not.toHaveBeenCalled();
      });
    }
  });
});
