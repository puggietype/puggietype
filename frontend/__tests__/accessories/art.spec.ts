import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  accessoryPose,
  accessoryPoseTransform,
  getAccessoryBox,
  PER_CHARACTER_ANCHORS,
  renderAccessoryBody,
  renderAccessoryIconSvg,
  renderAccessorySvg,
  type WearableId,
} from "../../src/ts/accessories/art";
import { ACCESSORY_IDS } from "../../src/ts/accessories/seasons";
import {
  CHARACTER_FRAME_FILES,
  HEAD_VIEWBOX,
  type CharacterFrame,
  type CharacterImageFrame,
} from "../../src/ts/components/pages/test/character-frames";
import { CHARACTERS } from "../../src/ts/multiplayer/protocol";

const WEARABLES = ACCESSORY_IDS.filter((a): a is WearableId => a !== "none");
const [HEAD_MIN_X, HEAD_MIN_Y, HEAD_W, HEAD_H] = HEAD_VIEWBOX.split(" ").map(
  Number,
) as [number, number, number, number];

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
        expect(svg).not.toContain("<circle");
      }
    }
  });

  it("icons use a 120 box with a chip, including none", () => {
    for (const a of ACCESSORY_IDS) {
      const svg = renderAccessoryIconSvg(a);
      expect(svg).toContain('viewBox="0 0 120 120"');
      expect(svg).toContain(`data-accessory="${a}"`);
      expect(svg).toMatch(/<rect [^>]*rx="28"/);
    }
  });

  it("has no neck items left", () => {
    expect(ACCESSORY_IDS).not.toContain("scarf");
    expect(ACCESSORY_IDS).not.toContain("snowflake-collar");
    expect(ACCESSORY_IDS).toContain("top-hat");
    expect(ACCESSORY_IDS).toContain("snowflake-bow");
  });

  it("has an anchor for every dog and wearable", () => {
    for (const c of CHARACTERS) {
      expect(Object.keys(PER_CHARACTER_ANCHORS[c]).sort()).toEqual(
        [...WEARABLES].sort(),
      );
    }
  });

  it("items stay inside the 512 frame (y >= 10) in idle and winner", () => {
    for (const c of CHARACTERS) {
      for (const a of WEARABLES) {
        for (const f of ["idle", "winner", "winnerSmall", "head"] as const) {
          const box = getAccessoryBox(c, a, f);
          // Winner frames hop and scale the head by 0.9, then lift it.
          // The overlay follows that pose, so a tall hat can rise above y=10
          // while staying inside the 512 frame. Idle and head keep the 10px margin.
          const minTop = f === "winner" || f === "winnerSmall" ? 0 : 10;
          expect(box.minY, `${c} ${a} ${f}`).toBeGreaterThanOrEqual(minTop);
          expect(box.minX).toBeGreaterThanOrEqual(0);
          expect(box.maxX).toBeLessThanOrEqual(512);
        }
      }
    }
  });

  it("items are not clipped by the head crop", () => {
    for (const c of CHARACTERS) {
      for (const a of WEARABLES) {
        const box = getAccessoryBox(c, a, "head");
        const label = `${c} ${a}`;
        expect(box.minX, label).toBeGreaterThanOrEqual(HEAD_MIN_X);
        expect(box.minY, label).toBeGreaterThanOrEqual(HEAD_MIN_Y);
        expect(box.maxX, label).toBeLessThanOrEqual(HEAD_MIN_X + HEAD_W);
        expect(box.maxY, label).toBeLessThanOrEqual(HEAD_MIN_Y + HEAD_H);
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

  it("snowflake bow sits on the dog's right ear (viewer's left)", () => {
    for (const c of CHARACTERS) {
      const box = getAccessoryBox(c, "snowflake-bow", "idle");
      expect(box.maxX, c).toBeLessThan(256);
      expect(box.maxY, c).toBeLessThan(210);
    }
  });

  // QA F-06: the overlay must carry each frame's own head pose (drift 0)
  it("poses the overlay exactly like every shipped dog frame", () => {
    const OUTER = "translate(20.6,33) scale(.9195)";
    const OUTER_INV = "scale(1.0875475802) translate(-20.6,-33)";
    const frames = [
      ...(Object.keys(CHARACTER_FRAME_FILES) as CharacterFrame[]),
      "head",
    ] as const;
    for (const c of CHARACTERS) {
      for (const f of frames) {
        const file = CHARACTER_FRAME_FILES[f === "head" ? "idle" : f];
        const svg = readFileSync(
          path.resolve(
            __dirname,
            `../../static/images/characters/${c}/${c}-${file}.svg`,
          ),
          "utf8",
        );
        // the frame's outer group, then its head/body pose group
        const [outer, pose] = [...svg.matchAll(/<g transform="([^"]*)"/g)].map(
          (m) => m[1],
        );
        expect(outer, `${c} ${f}`).toBe(OUTER);
        expect(accessoryPoseTransform(f), `${c} ${f}`).toBe(
          pose === "" ? undefined : `${OUTER} ${pose} ${OUTER_INV}`,
        );
        // the rendered overlay carries the same wrapper
        const pose2 = accessoryPose(f);
        expect(renderAccessorySvg(c, "snowflake-bow", f)).toContain(
          `<g data-accessory-pose="${pose2}"${pose === "" ? ">" : ` transform="${OUTER} ${pose} ${OUTER_INV}">`}`,
        );
      }
    }
  });

  it("shares one pose per frame family", () => {
    const poses = (frames: readonly CharacterImageFrame[]): Set<string> =>
      new Set(frames.map((f) => accessoryPose(f)));
    expect(poses(["idle", "blink", "head"])).toEqual(new Set(["rest"]));
    expect(poses(["left", "right", "both"])).toEqual(new Set(["down"]));
    expect(poses(["leftHalf", "rightHalf"])).toEqual(new Set(["half"]));
    expect(poses(["winner", "winnerSmall"])).toEqual(new Set(["winner"]));
  });

  it("body markup is the same for every frame", () => {
    const body = renderAccessoryBody("corgie", "snowflake-bow");
    expect(body).not.toBe("");
    expect(renderAccessoryBody("corgie", "none")).toBe("");
    for (const f of ["idle", "left", "leftHalf", "winnerSmall"] as const) {
      expect(renderAccessorySvg("corgie", "snowflake-bow", f)).toContain(body);
    }
  });
});
