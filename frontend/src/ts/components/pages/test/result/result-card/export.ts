import { getAccountUser } from "../../../../../accounts/state";
import { lastDailyRun } from "../../../../../daily/session";
import { loadCharacter } from "../../../../../multiplayer/character-storage";
import { getFormatting } from "../../../../../states/core";
import {
  showErrorNotification,
  showNoticeNotification,
  showSuccessNotification,
} from "../../../../../states/notifications";
import { resultState } from "../../../../../states/result";
import { getLastResult } from "../../../../../states/test";
import { getTheme } from "../../../../../states/theme";
import { download } from "../../../../../utils/misc";
import {
  canvasToBlob,
  copyImageToClipboard,
} from "../../../../../utils/screenshot";
import { resultCardAvailable } from "./availability";
import { loadShowHandle } from "./handle-pref";
import {
  buildResultCardPayload,
  resultCardAlt,
  resultCardCaption,
  resultCardFilename,
  type ResultCardPayload,
} from "./payload";
import { stripPngMetadata } from "./png";
import { loadCardDog, loadCardFont, renderResultCardCanvas } from "./render";
import { resolveCardTheme } from "./theme";

export type ResultCard = {
  payload: ResultCardPayload;
  blob: Blob;
  file: File;
  caption: string;
  alt: string;
};

/**
 * The handle a card may show: the accounts API's generated displayName, only
 * when signed in to an account and opted in. Never the Firebase profile name
 * or the snapshot name.
 */
export function cardHandle(showHandle: boolean): string | undefined {
  if (!showHandle) return undefined;
  const user = getAccountUser();
  return user === null ? undefined : user.displayName;
}

/** the payload for the last solo result, or null when no card is offered */
/** the daily day and best-today flag when the last result was a daily run */
function dailyCardInfo(
  timestamp: number,
): { day: string; bestToday: boolean } | undefined {
  const run = lastDailyRun();
  if (run?.t !== timestamp) return undefined;
  return { day: run.day, bestToday: run.bestToday };
}

export function currentCardPayload(
  showHandle = loadShowHandle(),
): ResultCardPayload | null {
  if (!resultCardAvailable()) return null;
  const result = getLastResult();
  if (result === null) return null;
  return buildResultCardPayload(result, {
    character: loadCharacter(),
    formatting: getFormatting(),
    handle: cardHandle(showHandle),
    quoteGroup: resultState.details?.quote?.group,
    daily: dailyCardInfo(result.timestamp),
  });
}

/** canvas -> PNG blob with no text/metadata chunks */
export async function cardPngBlob(
  canvas: HTMLCanvasElement,
): Promise<Blob | null> {
  const blob = await canvasToBlob(canvas);
  if (blob === null) return null;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return new Blob([stripPngMetadata(bytes) as Uint8Array<ArrayBuffer>], {
    type: "image/png",
  });
}

export async function createResultCard(
  payload: ResultCardPayload,
): Promise<ResultCard | null> {
  const theme = resolveCardTheme(getTheme());
  const [dog] = await Promise.all([
    loadCardDog(payload, getTheme().subAlt),
    loadCardFont(),
  ]);
  const canvas = renderResultCardCanvas(payload, theme, { dog });
  const blob = await cardPngBlob(canvas);
  if (blob === null) return null;
  return {
    payload,
    blob,
    file: new File([blob], resultCardFilename(), { type: "image/png" }),
    caption: resultCardCaption(payload),
    alt: resultCardAlt(payload),
  };
}

/** a PNG file the browser says it can hand to the share sheet */
export function canShareCard(file: File): boolean {
  try {
    return (
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] })
    );
  } catch {
    return false;
  }
}

/** download() revokes its object URL straight after the click */
export function downloadCard(card: Pick<ResultCard, "blob">): void {
  try {
    download({ data: card.blob, filename: resultCardFilename() });
    showSuccessNotification("Result card download started");
  } catch (error) {
    console.error("Error downloading result card:", error);
    showErrorNotification("Failed to download result card");
  }
}

export async function copyCard(
  card: Pick<ResultCard, "blob">,
): Promise<boolean> {
  return copyImageToClipboard(card.blob, {
    what: "result card",
    openTabOnFail: false,
    failHint: "Use Download or Share instead.",
  });
}

/**
 * Native share: files and the plain caption only (no `url`). Call it straight
 * from the click handler so the browser keeps the user activation. If the
 * share sheet fails, the card is downloaded instead.
 */
export async function shareCard(
  card: Pick<ResultCard, "blob" | "file" | "caption">,
): Promise<"shared" | "cancelled" | "failed"> {
  try {
    await navigator.share({ files: [card.file], text: card.caption });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return "cancelled";
    }
    console.error("Error sharing result card:", error);
    showNoticeNotification(
      "Could not open the share sheet, so the card is downloading instead.",
      { durationMs: 5000 },
    );
    downloadCard(card);
    return "failed";
  }
}

/** command line: make the card for the last result, then copy or download */
export async function runCardCommand(
  action: "copy" | "download",
): Promise<void> {
  if (!resultCardAvailable()) return;
  const payload = currentCardPayload();
  if (payload === null) {
    showErrorNotification("No result to make a card from");
    return;
  }
  const card = await createResultCard(payload);
  if (card === null) return;
  if (action === "copy") await copyCard(card);
  else downloadCard(card);
}

/** a revocable object URL slot: setting a new blob revokes the old URL */
export function createObjectUrlSlot(): {
  set: (blob: Blob) => string;
  revoke: () => void;
} {
  let url: string | undefined;
  const revoke = (): void => {
    if (url !== undefined) URL.revokeObjectURL(url);
    url = undefined;
  };
  return {
    set: (blob) => {
      revoke();
      url = URL.createObjectURL(blob);
      return url;
    },
    revoke,
  };
}
