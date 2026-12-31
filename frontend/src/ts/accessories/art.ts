/**
 * Accessory overlays for the dog frames. Each accessory is drawn once in its
 * own local space (~512-frame units at scale 1; origin = crown top for hats,
 * bow knot for the ear bow), then placed per dog with PER_CHARACTER_ANCHORS.
 * The overlay svg shares the frame's viewBox, so it stacks exactly on top of
 * the dog. Everything sits on the head or an ear: the dogs peek over a
 * keyboard with paws at the chin, so neck items would hide behind the paws.
 *
 * Style matches the dogs: bold --pug-ink outlines (7-8 units after scaling),
 * round caps/joins, flat warm fills, no dot patterns. Stripes are clipped in
 * code (no <clipPath> ids, so many copies can be inlined on one page).
 */
import {
  HEAD_VIEWBOX,
  type CharacterImageFrame,
} from "../components/pages/test/character-frames";
import type { PugFrame } from "../components/pages/test/pug-frames";
import type { Character } from "../multiplayer/protocol";
import type { AccessoryId } from "./seasons";

export type WearableId = Exclude<AccessoryId, "none">;
export type AccessoryAnchor = {
  x: number;
  y: number;
  scale: number;
  /** degrees, clockwise, about the anchor */
  rotate?: number;
};
type Point = readonly [number, number];
type Box = { minX: number; minY: number; maxX: number; maxY: number };

const INK = "var(--pug-ink, #1A1412)";
/** outline width in final (frame) units */
const OUTLINE = 7.5;

const C = {
  crimson: "#C93B3B",
  crimsonDark: "#8E2329",
  cream: "#FAF0DC",
  creamShade: "#DCC9A6",
  gold: "#F2C14E",
  softGold: "#F3D58C",
  navy: "#2C4A8A",
  plum: "#5B3F8C",
  plumLight: "#8466BC",
  plumDark: "#432C6C",
  frost: "#5BA4CF",
  ice: "#E8F4FA",
  iceBlue: "#7EC4E8",
  winter: "#2F6EA8",
  silver: "#F7FBFE",
  chip: "#F6EAD3",
  chipEdge: "#D8C3A0",
} as const;

/**
 * Idle-pose placement per dog (512x512 frame units). Measured idle head tops
 * at x=256: puggie 86, chowie 126, frenchie 137, tuckie 113 (topknot 83),
 * huskie/corgie/goldie 104, shibie 112; eye tops ~190-200.
 * - Hats are centered on the skull (x 256; the party hat's x offsets its +6
 *   tilt so the cone sits centered). Top hat and party hat use one scale and
 *   tilt on every dog; the brim/base sits on the crown, between upright ears.
 * - Earmuffs: band over the crown; muffs at the ear base on upright-eared dogs
 *   and on the ear flaps on floppy-eared dogs.
 * - The bow clips to the top of the dog's right ear (viewer's left), stays
 *   right of x 80 so the head crop keeps all of it.
 */
export const PER_CHARACTER_ANCHORS: Record<
  Character,
  Record<WearableId, AccessoryAnchor>
> = {
  puggie: {
    beanie: { x: 256, y: 122, scale: 0.92 },
    "top-hat": { x: 256, y: 83, scale: 0.72, rotate: -4 },
    "party-hat": { x: 251, y: 143, scale: 0.96, rotate: 6 },
    earmuffs: { x: 256, y: 106, scale: 0.95 },
    "snowflake-bow": { x: 164, y: 122, scale: 0.88, rotate: -14 },
  },
  chowie: {
    beanie: { x: 256, y: 126, scale: 0.82 },
    "top-hat": { x: 256, y: 103, scale: 0.72, rotate: -4 },
    "party-hat": { x: 251, y: 143, scale: 0.96, rotate: 6 },
    earmuffs: { x: 256, y: 132, scale: 0.86 },
    "snowflake-bow": { x: 164, y: 130, scale: 0.84, rotate: -10 },
  },
  frenchie: {
    beanie: { x: 256, y: 122, scale: 0.8 },
    "top-hat": { x: 256, y: 114, scale: 0.72, rotate: -4 },
    "party-hat": { x: 251, y: 149, scale: 0.96, rotate: 6 },
    earmuffs: { x: 256, y: 108, scale: 0.86 },
    "snowflake-bow": { x: 162, y: 92, scale: 0.84, rotate: -18 },
  },
  tuckie: {
    beanie: { x: 256, y: 136, scale: 0.9 },
    "top-hat": { x: 256, y: 90, scale: 0.72, rotate: -4 },
    "party-hat": { x: 251, y: 143, scale: 0.96, rotate: 6 },
    earmuffs: { x: 256, y: 125, scale: 0.95 },
    "snowflake-bow": { x: 158, y: 136, scale: 0.82, rotate: -10 },
  },
  huskie: {
    beanie: { x: 256, y: 128, scale: 0.84 },
    "top-hat": { x: 256, y: 83, scale: 0.72, rotate: -4 },
    "party-hat": { x: 251, y: 143, scale: 0.96, rotate: 6 },
    earmuffs: { x: 256, y: 112, scale: 0.88 },
    "snowflake-bow": { x: 162, y: 92, scale: 0.84, rotate: -18 },
  },
  corgie: {
    beanie: { x: 256, y: 128, scale: 0.8 },
    "top-hat": { x: 256, y: 83, scale: 0.72, rotate: -4 },
    "party-hat": { x: 251, y: 143, scale: 0.96, rotate: 6 },
    earmuffs: { x: 256, y: 118, scale: 0.88 },
    "snowflake-bow": { x: 162, y: 84, scale: 0.84, rotate: -18 },
  },
  shibie: {
    beanie: { x: 256, y: 128, scale: 0.82 },
    "top-hat": { x: 256, y: 89, scale: 0.72, rotate: -4 },
    "party-hat": { x: 251, y: 143, scale: 0.96, rotate: 6 },
    earmuffs: { x: 256, y: 98, scale: 0.88 },
    "snowflake-bow": { x: 176, y: 88, scale: 0.84, rotate: -12 },
  },
  goldie: {
    beanie: { x: 256, y: 128, scale: 0.88 },
    "top-hat": { x: 256, y: 83, scale: 0.72, rotate: -4 },
    "party-hat": { x: 251, y: 143, scale: 0.96, rotate: 6 },
    earmuffs: { x: 256, y: 124, scale: 0.95 },
    "snowflake-bow": { x: 164, y: 138, scale: 0.88, rotate: -12 },
  },
};

/** items never reach above this (frame units); bigger ones shrink to fit */
const HEAD_MIN_Y = 12;

// ---------------------------------------------------------------- geometry

const n = (v: number): string => String(Math.round(v * 10) / 10);
const pts = (p: readonly Point[]): string =>
  p.map(([x, y]) => `${n(x)},${n(y)}`).join(" ");

/** Sutherland-Hodgman: `subject` clipped to the convex polygon `clip` */
function clipPolygon(
  subject: readonly Point[],
  clip: readonly Point[],
): Point[] {
  let out: Point[] = [...subject];
  // orientation of the clip polygon, so "inside" works either winding
  let area = 0;
  for (let i = 0; i < clip.length; i++) {
    const [x1, y1] = clip[i] as Point;
    const [x2, y2] = clip[(i + 1) % clip.length] as Point;
    area += x1 * y2 - x2 * y1;
  }
  const sign = area >= 0 ? 1 : -1;
  for (let i = 0; i < clip.length && out.length > 0; i++) {
    const a = clip[i] as Point;
    const b = clip[(i + 1) % clip.length] as Point;
    const inside = (p: Point): boolean =>
      sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) >=
      0;
    const cross = (p: Point, q: Point): Point => {
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const t = (ex * (a[1] - p[1]) - ey * (a[0] - p[0])) / (ex * dy - ey * dx);
      return [p[0] + t * dx, p[1] + t * dy];
    };
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const cur = input[j] as Point;
      const prev = input[(j + input.length - 1) % input.length] as Point;
      if (inside(cur)) {
        if (!inside(prev)) out.push(cross(prev, cur));
        out.push(cur);
      } else if (inside(prev)) {
        out.push(cross(prev, cur));
      }
    }
  }
  return out;
}

function cubic(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  steps = 16,
): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([
      u * u * u * p0[0] +
        3 * u * u * t * p1[0] +
        3 * u * t * t * p2[0] +
        t * t * t * p3[0],
      u * u * u * p0[1] +
        3 * u * u * t * p1[1] +
        3 * u * t * t * p2[1] +
        t * t * t * p3[1],
    ]);
  }
  return out;
}

function rotatePoint([x, y]: Point, deg: number): Point {
  const r = (deg * Math.PI) / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
}

/** fluffy round outline: `bumps` soft arcs around a circle */
function fluffPath(cx: number, cy: number, r: number, bumps: number): string {
  const step = (Math.PI * 2) / bumps;
  const bump = r * Math.sin(step / 2) * 1.15;
  let d = "";
  for (let i = 0; i <= bumps; i++) {
    const a = -Math.PI / 2 + i * step;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    d +=
      i === 0
        ? `M${n(x)},${n(y)}`
        : `A${n(bump)},${n(bump)} 0 0 1 ${n(x)},${n(y)}`;
  }
  return `${d}Z`;
}

function starPoints(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points: number,
): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 === 0 ? outer : inner;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

// ------------------------------------------------------------------ drawings
// `w` = outline width in local units (OUTLINE / scale), so every dog gets the
// same visible line weight whatever the accessory's size.

type Drawing = { svg: (w: number) => string; bounds: Box };

const ink = (w: number): string =>
  `stroke="${INK}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"`;

function beanie(w: number): string {
  const domeD = "M-100,34 C-104,-38 -56,-82 0,-82 C56,-82 104,-38 100,34 Z";
  const dome: Point[] = [
    ...cubic([-100, 34], [-104, -38], [-56, -82], [0, -82]),
    ...cubic([0, -82], [56, -82], [104, -38], [100, 34]).slice(1),
  ];
  const stripe = clipPolygon(
    [
      [-120, -26],
      [120, -26],
      [120, -6],
      [-120, -6],
    ],
    dome,
  );
  // knit ribs: soft vertical seams fanning down the crown (lines, not dots)
  const ribs = [-2, -1, 0, 1, 2]
    .map(
      (k) => `M${k * 14},${-70 + Math.abs(k) * 5} Q${k * 30},-30 ${k * 36},28`,
    )
    .join(" ");
  const cuffRibs = Array.from({ length: 13 }, (_, i) => -90 + i * 15)
    .map((x) => `M${x},30 V50`)
    .join(" ");
  return [
    `<path d="${domeD}" fill="${C.crimson}"/>`,
    `<path d="${ribs}" fill="none" stroke="${C.crimsonDark}" stroke-opacity="0.45" stroke-width="${n(w * 0.5)}" stroke-linecap="round"/>`,
    `<polygon points="${pts(stripe)}" fill="${C.softGold}"/>`,
    `<path d="M-112,-26 H112 M-112,-6 H112" fill="none"/>`,
    `<path d="${domeD}" fill="none" ${ink(w)}/>`,
    `<rect x="-110" y="20" width="220" height="40" rx="20" fill="${C.cream}" ${ink(w)}/>`,
    `<path d="${cuffRibs}" fill="none" stroke="${C.creamShade}" stroke-width="${n(w * 0.5)}" stroke-linecap="round"/>`,
    `<path d="${fluffPath(0, -92, 24, 9)}" fill="${C.cream}" ${ink(w)}/>`,
    `<path d="M-9,-98 q7,-6 14,0 M-4,-86 q6,5 12,0" fill="none" stroke="${C.creamShade}" stroke-width="${n(w * 0.5)}" stroke-linecap="round"/>`,
  ].join("");
}

function partyHat(w: number): string {
  const cone: Point[] = [
    [-56, 14],
    [0, -100],
    [56, 14],
  ];
  // bold diagonal stripes, clipped exactly to the cone
  const stripes = [-70, -20, 30]
    .map((o) =>
      clipPolygon(
        [
          [o - 60, 30],
          [o + 40, -110],
          [o + 66, -110],
          [o - 34, 30],
        ],
        cone,
      ),
    )
    .filter((s) => s.length > 2)
    .map((s) => `<polygon points="${pts(s)}" fill="${C.gold}"/>`)
    .join("");
  // scalloped gold trim along the base
  let trim = "M-66,6";
  for (let i = 0; i < 6; i++) {
    const x = -66 + (i + 1) * 22;
    trim += ` A11,11 0 0 0 ${x},6`;
  }
  trim += " L66,-2 L-66,-2 Z";
  return [
    `<polygon points="${pts(cone)}" fill="${C.navy}"/>`,
    stripes,
    `<polygon points="${pts(cone)}" fill="none" ${ink(w)}/>`,
    `<path d="${trim}" fill="${C.gold}" ${ink(w)}/>`,
    `<polygon points="${pts(starPoints(0, -104, 22, 9, 8))}" fill="${C.gold}" ${ink(w * 0.85)}/>`,
  ].join("");
}

function earmuffs(w: number): string {
  const band = "M-138,30 C-144,-40 144,-40 138,30";
  const muff = (side: -1 | 1): string => {
    const cx = side * 138;
    return [
      `<rect x="${cx - 13}" y="12" width="26" height="22" rx="8" fill="${C.frost}" ${ink(w * 0.85)}/>`,
      `<path d="${fluffPath(cx, 46, 34, 11)}" fill="${C.ice}" ${ink(w)}/>`,
      `<path d="${fluffPath(cx, 46, 18, 7)}" fill="${C.iceBlue}" stroke="${C.frost}" stroke-width="${n(w * 0.45)}" stroke-linejoin="round"/>`,
    ].join("");
  };
  return [
    `<path d="${band}" fill="none" stroke="${INK}" stroke-width="${n(14 + w * 2)}" stroke-linecap="round"/>`,
    `<path d="${band}" fill="none" stroke="${C.frost}" stroke-width="14" stroke-linecap="round"/>`,
    `<path d="M-124,-8 C-110,-44 110,-44 124,-8" fill="none" stroke="${C.iceBlue}" stroke-opacity="0.7" stroke-width="${n(w * 0.5)}" stroke-linecap="round"/>`,
    muff(-1),
    muff(1),
  ].join("");
}

/** small New Year top hat: plum crown, gold band + star, curved brim */
function topHat(w: number): string {
  const crown: Point[] = [
    [-54, 48],
    [-60, -74],
    ...cubic([-60, -74], [-30, -86], [30, -86], [60, -74], 8).slice(1),
    [54, 48],
  ];
  const band = clipPolygon(
    [
      [-90, 2],
      [90, 2],
      [90, 34],
      [-90, 34],
    ],
    crown,
  );
  const lid = "M-60,-74 C-30,-62 30,-62 60,-74 C30,-86 -30,-86 -60,-74 Z";
  const brim =
    "M-100,34 C-50,52 50,52 100,34 C116,42 112,68 94,70 C40,84 -40,84 -94,70 C-112,68 -116,42 -100,34 Z";
  return [
    `<polygon points="${pts(crown)}" fill="${C.plum}" ${ink(w)}/>`,
    // soft sheen down the left side
    `<path d="M-40,-60 L-37,0" fill="none" stroke="${C.plumLight}" stroke-width="${n(w * 1.1)}" stroke-linecap="round"/>`,
    `<path d="${lid}" fill="${C.plumLight}" ${ink(w)}/>`,
    `<polygon points="${pts(band)}" fill="${C.gold}" ${ink(w)}/>`,
    `<polygon points="${pts(starPoints(0, -32, 21, 9, 5))}" fill="${C.gold}" ${ink(w * 0.85)}/>`,
    `<path d="${brim}" fill="${C.plum}" ${ink(w)}/>`,
    `<path d="M-78,60 C-40,70 40,70 78,60" fill="none" stroke="${C.plumLight}" stroke-width="${n(w * 0.6)}" stroke-linecap="round"/>`,
  ].join("");
}

/** six arms with a v at each tip; ink under-stroke + silver line = outlined */
function snowflake(w: number, r: number, line: number): string {
  const arms = Array.from({ length: 6 }, (_, i) => i * 60)
    .map((deg) => {
      const at = (p: Point): string => {
        const [x, y] = rotatePoint(p, deg);
        return `${n(x)},${n(y)}`;
      };
      return `M0,0 L${at([0, -r])} M${at([-r * 0.3, -r * 0.88])} L${at([0, -r * 0.58])} L${at([r * 0.3, -r * 0.88])}`;
    })
    .join(" ");
  const stroke = `fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  return [
    `<path d="${arms}" ${stroke} stroke="${INK}" stroke-width="${n(line + w * 2)}"/>`,
    `<path d="${arms}" ${stroke} stroke="${C.silver}" stroke-width="${n(line)}"/>`,
  ].join("");
}

/** ribbon bow clipped to one ear, a silver snowflake over the knot */
function snowflakeBow(w: number): string {
  const loop = (s: -1 | 1): string => {
    const x = (v: number): string => n(v * s);
    return `M0,0 C${x(-10)},-40 ${x(-70)},-58 ${x(-76)},-20 C${x(-80)},16 ${x(-34)},34 0,0 Z`;
  };
  const fold = (s: -1 | 1): string =>
    `M${n(-16 * s)},-6 Q${n(-40 * s)},-18 ${n(-56 * s)},-22`;
  const tail = (s: -1 | 1): string =>
    `M${n(-4 * s)},6 L${n(-26 * s)},50 L${n(-12 * s)},44 L${n(-4 * s)},56 L${n(10 * s)},10 Z`;
  return [
    `<path d="${tail(1)}" fill="${C.winter}" ${ink(w)}/>`,
    `<path d="${tail(-1)}" fill="${C.winter}" ${ink(w)}/>`,
    `<path d="${loop(1)}" fill="${C.frost}" ${ink(w)}/>`,
    `<path d="${loop(-1)}" fill="${C.frost}" ${ink(w)}/>`,
    `<path d="${fold(1)} ${fold(-1)}" fill="none" stroke="${C.winter}" stroke-width="${n(w * 0.7)}" stroke-linecap="round"/>`,
    snowflake(w, 24, 7),
  ].join("");
}

/** earmuffs picker icon: short tall band, big cups */
function earmuffsIcon(w: number): string {
  const band = "M-58,34 C-64,-96 64,-96 58,34";
  const muff = (side: -1 | 1): string => {
    const cx = side * 60;
    return [
      `<rect x="${cx - 14}" y="18" width="28" height="22" rx="8" fill="${C.frost}" ${ink(w * 0.85)}/>`,
      `<path d="${fluffPath(cx, 62, 40, 11)}" fill="${C.ice}" ${ink(w)}/>`,
      `<path d="${fluffPath(cx, 62, 22, 7)}" fill="${C.iceBlue}" stroke="${C.frost}" stroke-width="${n(w * 0.45)}" stroke-linejoin="round"/>`,
    ].join("");
  };
  return [
    `<path d="${band}" fill="none" stroke="${INK}" stroke-width="${n(16 + w * 2)}" stroke-linecap="round"/>`,
    `<path d="${band}" fill="none" stroke="${C.frost}" stroke-width="16" stroke-linecap="round"/>`,
    `<path d="M-44,-30 C-34,-78 34,-78 44,-30" fill="none" stroke="${C.iceBlue}" stroke-opacity="0.7" stroke-width="${n(w * 0.5)}" stroke-linecap="round"/>`,
    muff(-1),
    muff(1),
  ].join("");
}

/** local-space boxes (incl. outlines), for placement checks and icons */
const DRAWINGS: Record<WearableId, Drawing> = {
  beanie: {
    svg: beanie,
    bounds: { minX: -114, minY: -124, maxX: 114, maxY: 64 },
  },
  "top-hat": {
    svg: topHat,
    bounds: { minX: -118, minY: -90, maxX: 118, maxY: 88 },
  },
  "party-hat": {
    svg: partyHat,
    bounds: { minX: -70, minY: -130, maxX: 70, maxY: 22 },
  },
  earmuffs: {
    svg: earmuffs,
    bounds: { minX: -182, minY: -40, maxX: 182, maxY: 90 },
  },
  "snowflake-bow": {
    svg: snowflakeBow,
    bounds: { minX: -84, minY: -54, maxX: 84, maxY: 62 },
  },
};

/** picker-only drawings for items whose worn shape is too wide for a tile */
const ICON_DRAWINGS: Partial<Record<WearableId, Drawing>> = {
  earmuffs: {
    svg: earmuffsIcon,
    bounds: { minX: -110, minY: -80, maxX: 110, maxY: 110 },
  },
};

// ---------------------------------------------------------------- placement

/**
 * Typing and winner frames transform the dog inside the shared outer group
 * translate(20.6,33) scale(.9195). The overlay uses the same pose so it
 * stays locked to the head instead of drifting while the dog squashes or hops.
 */
const OUTER = "translate(20.6,33) scale(.9195)";
const OUTER_INV = "scale(1.0875475802) translate(-20.6,-33)";
const POSE_DOWN =
  "translate(0,1) translate(256,300) scale(1.016,.986) translate(-256,-300)";
const POSE_HALF =
  "translate(0,.4) translate(256,300) scale(1.006,.995) translate(-256,-300)";
const POSE_WINNER = "translate(25.6,-14) scale(.9)";

/**
 * Frames that share a body pose share an overlay transform: idle/blink/head
 * rest, left/right/both paws down, the half frames, winner/winnerSmall.
 */
export type AccessoryPose = "rest" | "down" | "half" | "winner";

export function accessoryPose(
  frame: CharacterImageFrame | PugFrame,
): AccessoryPose {
  if (frame === "left" || frame === "right" || frame === "both") {
    return "down";
  }
  if (frame === "leftHalf" || frame === "rightHalf") return "half";
  if (frame === "winner" || frame === "winnerSmall") return "winner";
  return "rest";
}

const POSE_TRANSFORMS: Record<AccessoryPose, string | undefined> = {
  rest: undefined,
  down: `${OUTER} ${POSE_DOWN} ${OUTER_INV}`,
  half: `${OUTER} ${POSE_HALF} ${OUTER_INV}`,
  winner: `${OUTER} ${POSE_WINNER} ${OUTER_INV}`,
};

/** the pose wrapper's transform for this frame (undefined = idle pose) */
export function accessoryPoseTransform(
  frame: CharacterImageFrame | PugFrame,
): string | undefined {
  return POSE_TRANSFORMS[accessoryPose(frame)];
}

/** idle placement for this dog and accessory; the frame pose is a wrapper */
export function getAccessoryAnchor(
  character: Character,
  accessory: WearableId,
  _frame: CharacterImageFrame | PugFrame,
): AccessoryAnchor {
  return fitBelowTop(
    PER_CHARACTER_ANCHORS[character][accessory],
    DRAWINGS[accessory].bounds,
  );
}

/** keep the brim where it is but shrink the item so its top stays >= HEAD_MIN_Y */
function fitBelowTop(anchor: AccessoryAnchor, b: Box): AccessoryAnchor {
  const top = boxOf(anchor, b).minY;
  if (top >= HEAD_MIN_Y) return anchor;
  // the top scales about the anchor: top = y + k * scale, k from the rotated box
  const k = (top - anchor.y) / anchor.scale;
  const brim = anchor.y + b.maxY * anchor.scale;
  // solve y + b.maxY*s = brim and y + k*s = HEAD_MIN_Y
  const scale = (brim - HEAD_MIN_Y) / (b.maxY - k);
  return { ...anchor, scale, y: brim - b.maxY * scale };
}

function boxOf(a: AccessoryAnchor, b: Box): Box {
  const corners = (
    [
      [b.minX, b.minY],
      [b.maxX, b.minY],
      [b.maxX, b.maxY],
      [b.minX, b.maxY],
    ] as Point[]
  ).map(([x, y]) => {
    const [rx, ry] = rotatePoint([x * a.scale, y * a.scale], a.rotate ?? 0);
    return [rx + a.x, ry + a.y] as Point;
  });
  return boundsOf(corners);
}

function boundsOf(corners: Point[]): Box {
  return {
    minX: Math.min(...corners.map((p) => p[0])),
    minY: Math.min(...corners.map((p) => p[1])),
    maxX: Math.max(...corners.map((p) => p[0])),
    maxY: Math.max(...corners.map((p) => p[1])),
  };
}

/** map a displayed point through the same pose the dog frame uses */
function posePoint(point: Point, frame: CharacterImageFrame | PugFrame): Point {
  const pose = accessoryPose(frame);
  if (pose === "rest") return point;
  const X = point[0];
  const Y = point[1];
  let x = (X - 20.6) / 0.9195;
  let y = (Y - 33) / 0.9195;
  if (pose === "winner") {
    x = 25.6 + 0.9 * x;
    y = -14 + 0.9 * y;
  } else if (pose === "down") {
    x = 256 + 1.016 * (x - 256);
    y = 1 + 300 + 0.986 * (y - 300);
  } else {
    x = 256 + 1.006 * (x - 256);
    y = 0.4 + 300 + 0.995 * (y - 300);
  }
  return [20.6 + 0.9195 * x, 33 + 0.9195 * y];
}

/** where the overlay lands in 512x512 frame units (outlines included) */
export function getAccessoryBox(
  character: Character,
  accessory: WearableId,
  frame: CharacterImageFrame | PugFrame,
): Box {
  const anchor = getAccessoryAnchor(character, accessory, frame);
  const b = DRAWINGS[accessory].bounds;
  const corners = (
    [
      [b.minX, b.minY],
      [b.maxX, b.minY],
      [b.maxX, b.maxY],
      [b.minX, b.maxY],
    ] as Point[]
  ).map(([x, y]) => {
    const [rx, ry] = rotatePoint(
      [x * anchor.scale, y * anchor.scale],
      anchor.rotate ?? 0,
    );
    return posePoint([rx + anchor.x, ry + anchor.y], frame);
  });
  return boundsOf(corners);
}

/** pose wrapper; AccessoryOverlay keeps one and only updates its transform */
function wrapPose(body: string, frame: CharacterImageFrame | PugFrame): string {
  const pose = accessoryPose(frame);
  const transform = POSE_TRANSFORMS[pose];
  const attr = transform === undefined ? "" : ` transform="${transform}"`;
  return `<g data-accessory-pose="${pose}"${attr}>${body}</g>`;
}

/** overlay viewBox: the frame's (HEAD_VIEWBOX for `head`) */
export function accessoryViewBox(
  frame: CharacterImageFrame | PugFrame,
): string {
  return frame === "head" ? HEAD_VIEWBOX : "0 0 512 512";
}

/**
 * The placed item in idle-pose frame units, without the svg or pose
 * wrapper: the same for every frame of one dog. "" for "none".
 */
export function renderAccessoryBody(
  character: Character,
  accessory: AccessoryId,
): string {
  if (accessory === "none") return "";
  return placed(getAccessoryAnchor(character, accessory, "idle"), accessory);
}

function placed(anchor: AccessoryAnchor, accessory: WearableId): string {
  const rotate = anchor.rotate === undefined ? "" : ` rotate(${anchor.rotate})`;
  return [
    `<g transform="translate(${n(anchor.x)} ${n(anchor.y)})${rotate} scale(${anchor.scale})">`,
    DRAWINGS[accessory].svg(OUTLINE / anchor.scale),
    "</g>",
  ].join("");
}

/**
 * Overlay svg for one dog frame: same viewBox as the frame (HEAD_VIEWBOX for
 * `head`), decorative and click-through. "" for "none".
 */
export function renderAccessorySvg(
  character: Character,
  accessory: AccessoryId,
  frame: CharacterImageFrame | PugFrame,
): string {
  if (accessory === "none") return "";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${accessoryViewBox(frame)}" aria-hidden="true" focusable="false" style="pointer-events: none" data-accessory="${accessory}">`,
    wrapPose(renderAccessoryBody(character, accessory), frame),
    "</svg>",
  ].join("");
}

/** icon outline in the 120 box: ~3px at a 48px tile */
const ICON_OUTLINE = 7;
/** item fills this much of the 120 box (chip inset 2) */
const ICON_FILL = 104;

const iconSvg = (id: AccessoryId, body: string): string =>
  [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false" style="pointer-events: none" data-accessory="${id}">`,
    // light chip so the ink outlines read on dark and light themes alike
    `<rect x="2" y="2" width="116" height="116" rx="28" fill="${C.chip}" stroke="${C.chipEdge}" stroke-width="3"/>`,
    body,
    "</svg>",
  ].join("");

/** standalone centred picker icon on a light chip, viewBox 0 0 120 120 */
export function renderAccessoryIconSvg(accessory: AccessoryId): string {
  if (accessory === "none") {
    // empty-slot sign, same visual weight as the items
    return iconSvg(
      "none",
      `<path d="M60,22 A38,38 0 1 1 59.9,22 Z M33,33 L87,87" fill="none" stroke="${INK}" stroke-opacity="0.55" stroke-width="${ICON_OUTLINE + 2}" stroke-linecap="round"/>`,
    );
  }
  const drawing = ICON_DRAWINGS[accessory] ?? DRAWINGS[accessory];
  const b = drawing.bounds;
  const scale = ICON_FILL / Math.max(b.maxX - b.minX, b.maxY - b.minY);
  const x = 60 - ((b.minX + b.maxX) / 2) * scale;
  const y = 60 - ((b.minY + b.maxY) / 2) * scale;
  return iconSvg(
    accessory,
    [
      `<g transform="translate(${n(x)} ${n(y)}) scale(${Math.round(scale * 1000) / 1000})">`,
      drawing.svg(ICON_OUTLINE / scale),
      "</g>",
    ].join(""),
  );
}
