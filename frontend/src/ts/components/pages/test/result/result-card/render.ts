import type { CardTheme } from "./theme";
import type { ResultCardPayload } from "./payload";

import { loadCharacterSvg } from "../../character-frames";

export const CARD_SIZE = 1080;

/** the bundled default font; nothing new is loaded */
const FONT = '"JetBrains Mono", monospace';
const PAD = 96;

/** --pug-ink and the pug tokens .dog-color puts back (core.scss) */
const DOG_TOKENS =
  "--pug-fill:#f0d9b5;--pug-paw:#f6e6cc;--pug-mask:#3b2b23;--pug-bean:#f09aa2;--pug-blush:#f4a6a6;--pug-thumb:#8a5e3c;";
const PUG_INK = "#161514";

type Ctx = Pick<
  CanvasRenderingContext2D,
  | "fillStyle"
  | "font"
  | "textAlign"
  | "textBaseline"
  | "fillRect"
  | "fillText"
  | "measureText"
  | "drawImage"
>;

/** our own dog svg (same origin), drawable to a canvas */
export async function loadCardDog(
  payload: Pick<ResultCardPayload, "character">,
  desk: string,
): Promise<HTMLImageElement | undefined> {
  const svg = await loadCharacterSvg(payload.character, "winner");
  if (svg === undefined) return undefined;
  const sized = svg.replace(/^<svg([^>]*)>/, (_m, attrs: string) => {
    const tokens = `${DOG_TOKENS}--pug-desk:${desk};`;
    const withStyle = /\sstyle="/.test(attrs)
      ? attrs.replace(/\sstyle="/, ` style="${tokens}`)
      : `${attrs} style="${tokens}"`;
    return `<svg${withStyle} width="512" height="512" color="${PUG_INK}">`;
  });
  const img = new Image();
  img.decoding = "async";
  const loaded = new Promise<boolean>((resolve) => {
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
  });
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`;
  return (await loaded) ? img : undefined;
}

/** make sure the canvas draws with the bundled font, not a fallback */
export async function loadCardFont(): Promise<void> {
  try {
    await document.fonts?.load(`64px ${FONT}`);
  } catch {
    // monospace fallback is fine
  }
}

function fitText(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  maxWidth: number,
): void {
  ctx.font = `${size}px ${FONT}`;
  const width = ctx.measureText(text).width;
  if (width > maxWidth && width > 0) {
    ctx.font = `${Math.floor((size * maxWidth) / width)}px ${FONT}`;
  }
  ctx.fillText(text, x, y);
}

/**
 * Draws the 1080x1080 card from the payload alone (no DOM capture). Pure
 * apart from the canvas: pass one in, or a new one is made.
 */
export function renderResultCardCanvas(
  payload: ResultCardPayload,
  theme: CardTheme,
  options: { dog?: CanvasImageSource; canvas?: HTMLCanvasElement } = {},
): HTMLCanvasElement {
  const canvas = options.canvas ?? document.createElement("canvas");
  canvas.width = CARD_SIZE;
  canvas.height = CARD_SIZE;
  const ctx = canvas.getContext("2d") as Ctx | null;
  if (ctx === null) return canvas;

  const right = CARD_SIZE - PAD;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, CARD_SIZE, CARD_SIZE);
  ctx.textBaseline = "alphabetic";

  // site mark and date
  ctx.textAlign = "left";
  ctx.fillStyle = theme.text;
  fitText(ctx, payload.site, PAD, PAD + 48, 52, 520);
  ctx.textAlign = "right";
  ctx.fillStyle = theme.label;
  if (payload.daily === undefined) {
    fitText(ctx, payload.date, right, PAD + 48, 44, 360);
  } else {
    // the UTC date is in the daily line, so the corner holds the badge
    if (payload.daily.bestToday) {
      ctx.fillStyle = theme.text;
      fitText(ctx, "best today", right, PAD + 48, 44, 360);
    }
    ctx.textAlign = "left";
    ctx.fillStyle = theme.accent;
    fitText(ctx, payload.daily.label, PAD, 210, 48, CARD_SIZE - PAD * 2);
  }

  // speed
  ctx.textAlign = "left";
  ctx.fillStyle = theme.label;
  fitText(ctx, payload.unit, PAD, 300, 64, 400);
  ctx.fillStyle = theme.accent;
  fitText(ctx, payload.speed, PAD - 12, 560, 280, CARD_SIZE - PAD * 2);

  // accuracy and raw
  ctx.fillStyle = theme.label;
  fitText(ctx, "acc", PAD, 680, 48, 260);
  fitText(ctx, "raw", PAD + 300, 680, 48, 220);
  ctx.fillStyle = theme.text;
  fitText(ctx, payload.accuracy, PAD, 790, 110, 280);
  fitText(ctx, payload.raw, PAD + 300, 790, 110, 220);

  // test type and handle
  ctx.fillStyle = theme.label;
  fitText(ctx, payload.testType, PAD, 900, 48, 520);
  if (payload.handle !== undefined) {
    ctx.fillStyle = theme.text;
    fitText(ctx, payload.handle, PAD, 990, 48, 520);
  }

  if (options.dog !== undefined) {
    ctx.drawImage(options.dog, 640, 580, 380, 380);
  }
  return canvas;
}
