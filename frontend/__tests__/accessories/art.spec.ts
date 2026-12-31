import { describe, expect, it } from "vitest";

import {
  ACCESSORY_SLOTS,
  getAccessoryBox,
  PER_CHARACTER_ANCHORS,
  renderAccessoryIconSvg,
  renderAccessorySvg,
  type WearableId,
} from "../../src/ts/accessories/art";
import { HEAD_VIEWBOX } from "../../src/ts/components/pages/test/character-frames";
import { CHARACTERS } from "../../src/ts/multiplayer/protocol";

const WEARABLES = Object.keys(ACCESSORY_SLOTS) as WearableId[];
const HEAD_ITEMS = WEARABLES.filter((a) => ACCESSORY_SLOTS[a] === "head");
const NECK_ITEMS = WEARABLES.filter((a) => ACCESSORY_SLOTS[a] === "neck");

describe("accessory art", () => {
  it("renders nothing for none", () => {
    expect(renderAccessorySvg("puggie", "none", "idle")).toBe("");
    expect(renderAccessorySvg("corgie", "none", "head")).toBe("");
  });

  it("uses the head viewBox for head frames and 512 for the rest", () => {
    for (const a of WEARABLES) {
      expect(renderAccessorySvg("puggie", a, "head")).toContain(
        `viewBox="${HEAD_VIEWBOX}"`,
      );
      for (const f of ["idle", "winner", "winnerSmall", "left"] as const) {
        expect(renderAccessorySvg("goldie", a, f)).toContain(
          'viewBox="0 0 512 512"',
        );
      }
    }
  });

  it("is decorative and click-through", () => {
    for (const c of CHARACTERS) {
      for (const a of WEARABLES) {
        const svg = renderAccessorySvg(c, a, "idle");
        expect(svg).toMatch(/^<svg [^>]*aria-hidden="true"/);
        expect(svg).toMatch(/^<svg [^>]*pointer-events: none/);
        expect(svg).toContain(`data-accessory="${a}"`);
        expect(svg).toContain("var(--pug-ink, #1A1412)");
      }
    }
  });

  it("has no dot patterns", () => {
    for (const a of WEARABLES) {
      for (const svg of [
        renderAccessorySvg("puggie", a, "idle"),
        renderAccessoryIconSvg(a),
      ]) {
        expect(svg).not.toContain("<pattern");
        // the collar ring is the only circle anywhere
        const circles = svg.match(/<circle/g) ?? [];
        expect(circles.length).toBe(a === "snowflake-collar" ? 2 : 0);
      }
    }
  });

  it("icons use a 120 box", () => {
    for (const a of WEARABLES) {
      expect(renderAccessoryIconSvg(a)).toContain('viewBox="0 0 120 120"');
    }
  });

  it("has an anchor for every dog and wearable", () => {
    for (const c of CHARACTERS) {
      expect(Object.keys(PER_CHARACTER_ANCHORS[c]).sort()).toEqual(
        [...WEARABLES].sort(),
      );
    }
  });

  it("head items stay inside the frame top (y >= 10) in idle and winner", () => {
    for (const c of CHARACTERS) {
      for (const a of HEAD_ITEMS) {
        for (const f of ["idle", "winner", "winnerSmall", "head"] as const) {
          const box = getAccessoryBox(c, a, f);
          expect(box.minY, `${c} ${a} ${f}`).toBeGreaterThanOrEqual(10);
          expect(box.minX).toBeGreaterThanOrEqual(0);
          expect(box.maxX).toBeLessThanOrEqual(512);
        }
      }
    }
  });

  it("brimmed head items stop above the eyes (eye tops ~y 190)", () => {
    for (const c of CHARACTERS) {
      for (const a of ["beanie", "party-hat"] as const) {
        expect(getAccessoryBox(c, a, "idle").maxY, `${c} ${a}`).toBeLessThan(
          196,
        );
      }
    }
  });

  it("neck items sit at the chin line, above the keyboard", () => {
    for (const c of CHARACTERS) {
      for (const a of NECK_ITEMS) {
        const box = getAccessoryBox(c, a, "idle");
        expect(box.minY, `${c} ${a}`).toBeGreaterThan(270);
        expect(box.maxY, `${c} ${a}`).toBeLessThan(380);
      }
    }
  });

  it("neck items fit inside the head crop (bottom <= 296)", () => {
    for (const c of CHARACTERS) {
      for (const a of NECK_ITEMS) {
        const box = getAccessoryBox(c, a, "head");
        expect(box.maxY, `${c} ${a}`).toBeLessThanOrEqual(296);
        expect(box.minY, `${c} ${a}`).toBeGreaterThan(220);
      }
    }
  });
});
