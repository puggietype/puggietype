/**
 * Accessory overlays for the dog frames. Each accessory is drawn once in its
 * own local space (origin = crown top for head items, chin/desk line for neck
 * items; ~512-frame units at scale 1), then placed per dog with
 * PER_CHARACTER_ANCHORS. The overlay svg shares the frame's viewBox, so it
 * stacks exactly on top of the dog.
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
  pine: "#2B7A57",
  pineDark: "#1F5C41",
  navy: "#2C4A8A",
  frost: "#5BA4CF",
  ice: "#E8F4FA",
  iceBlue: "#7EC4E8",
  winter: "#2F6EA8",
  winterLight: "#5B93C7",
  silver: "#EEF6FC",
} as const;

export const ACCESSORY_SLOTS: Record<WearableId, "head" | "neck"> = {
  beanie: "head",
  "party-hat": "head",
  earmuffs: "head",
  scarf: "neck",
  "snowflake-collar": "neck",
};

/**
 * Idle-pose placement per dog (512x512 frame units). Head items: x/y = crown
 * point; measured from each dog's idle head outline (top at x=256: puggie 86,
 * chowie 126, frenchie 137, tuckie 113 (topknot 83), huskie/corgie/goldie
 * 104, shibie 112) so the cuff/band stays above the brows and eyes. Neck
 * items: the chin line where the head meets the desk (~y 300), below each
 * dog's mouth/tongue and between its paws. The collar sits ~7 higher so its
 * charm clears the keys, except puggie/chowie whose mouths reach the chin line.
 */
export const PER_CHARACTER_ANCHORS: Record<
  Character,
  Record<WearableId, AccessoryAnchor>
> = {
  puggie: {
    beanie: { x: 256, y: 122, scale: 0.92 },
    "party-hat": { x: 292, y: 143, scale: 0.91, rotate: 14 },
    earmuffs: { x: 256, y: 105, scale: 1.02 },
    scarf: { x: 256, y: 300, scale: 1 },
    "snowflake-collar": { x: 256, y: 300, scale: 1 },
  },
  chowie: {
    beanie: { x: 256, y: 128, scale: 0.78 },
    "party-hat": { x: 290, y: 147, scale: 0.94, rotate: 14 },
    earmuffs: { x: 256, y: 139, scale: 0.96 },
    scarf: { x: 256, y: 300, scale: 1 },
    "snowflake-collar": { x: 256, y: 300, scale: 1 },
  },
  frenchie: {
    beanie: { x: 256, y: 126, scale: 0.74 },
    "party-hat": { x: 284, y: 144, scale: 0.93, rotate: 12 },
    earmuffs: { x: 256, y: 140, scale: 0.88 },
    scarf: { x: 256, y: 300, scale: 1 },
    "snowflake-collar": { x: 256, y: 293, scale: 1 },
  },
  tuckie: {
    beanie: { x: 256, y: 136, scale: 0.9 },
    "party-hat": { x: 288, y: 147, scale: 0.94, rotate: 14 },
    earmuffs: { x: 256, y: 125, scale: 1.04 },
    scarf: { x: 256, y: 300, scale: 1 },
    "snowflake-collar": { x: 256, y: 293, scale: 1 },
  },
  huskie: {
    beanie: { x: 256, y: 128, scale: 0.84 },
    "party-hat": { x: 284, y: 147, scale: 0.95, rotate: 12 },
    earmuffs: { x: 256, y: 119, scale: 0.98 },
    scarf: { x: 256, y: 302, scale: 1 },
    "snowflake-collar": { x: 256, y: 295, scale: 1 },
  },
  corgie: {
    beanie: { x: 256, y: 128, scale: 0.8 },
    "party-hat": { x: 280, y: 143, scale: 0.93, rotate: 10 },
    earmuffs: { x: 256, y: 119, scale: 0.98 },
    scarf: { x: 256, y: 300, scale: 1 },
    "snowflake-collar": { x: 256, y: 293, scale: 1 },
  },
  shibie: {
    beanie: { x: 256, y: 128, scale: 0.82 },
    "party-hat": { x: 284, y: 147, scale: 0.95, rotate: 12 },
    earmuffs: { x: 256, y: 127, scale: 0.98 },
    scarf: { x: 256, y: 300, scale: 1 },
    "snowflake-collar": { x: 256, y: 293, scale: 1 },
  },
  goldie: {
    beanie: { x: 256, y: 128, scale: 0.88 },
    "party-hat": { x: 288, y: 147, scale: 0.94, rotate: 14 },
    earmuffs: { x: 256, y: 119, scale: 1.04 },
    scarf: { x: 256, y: 300, scale: 1 },
    "snowflake-collar": { x: 256, y: 293, scale: 1 },
  },
};

/**
 * Winner frames: the dog hops up (head ~21 units higher, chin above the
 * desk), so head items move up and neck items move to the visible chin.
 */
const WINNER_SHIFT: Record<Character, { head: number; neck: number }> = {
  puggie: { head: -20, neck: -4 },
  chowie: { head: -22, neck: -18 },
  frenchie: { head: -23, neck: -12 },
  tuckie: { head: -21, neck: -16 },
  huskie: { head: -20, neck: -14 },
  corgie: { head: -20, neck: -22 },
  shibie: { head: -21, neck: -18 },
  goldie: { head: -20, neck: -16 },
};
/** head crop ends at y 300: lift neck items so the band shows */
const HEAD_CROP_NECK_SHIFT = 0;
/** head items never reach above this (frame units); bigger ones shrink to fit */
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
  const band = "M-150,30 C-156,-40 156,-40 150,30";
  const muff = (side: -1 | 1): string => {
    const cx = side * 150;
    return [
      `<rect x="${cx - 13}" y="12" width="26" height="22" rx="8" fill="${C.frost}" ${ink(w * 0.85)}/>`,
      `<path d="${fluffPath(cx, 46, 34, 11)}" fill="${C.ice}" ${ink(w)}/>`,
      `<path d="${fluffPath(cx, 46, 18, 7)}" fill="${C.iceBlue}" stroke="${C.frost}" stroke-width="${n(w * 0.45)}" stroke-linejoin="round"/>`,
    ].join("");
  };
  return [
    `<path d="${band}" fill="none" stroke="${INK}" stroke-width="${n(14 + w * 2)}" stroke-linecap="round"/>`,
    `<path d="${band}" fill="none" stroke="${C.frost}" stroke-width="14" stroke-linecap="round"/>`,
    `<path d="M-136,-8 C-120,-44 120,-44 136,-8" fill="none" stroke="${C.iceBlue}" stroke-opacity="0.7" stroke-width="${n(w * 0.5)}" stroke-linecap="round"/>`,
    muff(-1),
    muff(1),
  ].join("");
}

function scarf(w: number): string {
  // neck wrap: soft band whose ends tuck behind the paws
  const wrap: Point[] = [
    ...cubic([-64, -16], [-34, -9], [34, -9], [64, -16], 10),
    ...cubic([67, 14], [34, 22], [-34, 22], [-67, 14], 10),
  ];
  const wrapD = `M-64,-16 C-34,-9 34,-9 64,-16 Q76,-2 67,14 C34,22 -34,22 -67,14 Q-76,-2 -64,-16 Z`;
  const wrapStripes = [
    { x: -46, c: C.cream },
    { x: -32, c: C.crimson },
    { x: 2, c: C.cream },
  ]
    .map(({ x, c }) => {
      const s = clipPolygon(wrap, [
        [x, -30],
        [x + 8, -30],
        [x + 8, 30],
        [x, 30],
      ]);
      return s.length > 2 ? `<polygon points="${pts(s)}" fill="${c}"/>` : "";
    })
    .join("");
  const tail = (
    top: Point,
    len: number,
    tilt: number,
    half: number,
  ): string => {
    // straight tail with a notched fringe end, then rotated into place
    const body: Point[] = [
      [-half, 0],
      [half, 0],
      [half + 3, len],
      [-half - 3, len],
    ];
    const bands = [
      { y0: len - 26, y1: len - 19, c: C.cream },
      { y0: len - 16, y1: len - 10, c: C.crimson },
    ]
      .map(({ y0, y1 }) =>
        clipPolygon(
          [
            [-60, y0],
            [60, y0],
            [60, y1],
            [-60, y1],
          ],
          body,
        ),
      )
      .map(
        (p, i) =>
          `<polygon points="${pts(p.map((q) => place(q)))}" fill="${i === 0 ? C.cream : C.crimson}"/>`,
      )
      .join("");
    function place(p: Point): Point {
      const [x, y] = rotatePoint(p, tilt);
      return [x + top[0], y + top[1]];
    }
    // fringe: three notches cut into the bottom edge
    const fw = (half + 3) * 2;
    const fringe: Point[] = [];
    for (let i = 0; i <= 6; i++) {
      fringe.push([half + 3 - (i * fw) / 6, len + (i % 2 === 0 ? 0 : -8)]);
    }
    const outline = [[-half, 0] as Point, [half, 0] as Point, ...fringe].map(
      place,
    );
    return [
      `<polygon points="${pts(outline)}" fill="${C.pine}"/>`,
      bands,
      `<polygon points="${pts(outline)}" fill="none" ${ink(w)}/>`,
    ].join("");
  };
  return [
    // short enough that the fringe clears the keyboard rim on idle/winner
    tail([40, 4], 33, -14, 13),
    tail([28, 2], 43, 10, 14),
    `<path d="${wrapD}" fill="${C.pine}"/>`,
    wrapStripes,
    `<path d="${wrapD}" fill="none" ${ink(w)}/>`,
    // knot on the right where the tails hang from,
    `<path d="M20,-10 C34,-18 52,-12 52,2 C52,16 34,20 22,14 C14,8 12,-4 20,-10 Z" fill="${C.pine}" ${ink(w)}/>`,
    `<path d="M30,-4 q8,4 12,12" fill="none" stroke="${C.pineDark}" stroke-width="${n(w * 0.5)}" stroke-linecap="round"/>`,
  ].join("");
}

function snowflakeCollar(w: number): string {
  const bandD = "M-60,-12 C-30,-4 30,-4 60,-12 L62,4 C30,12 -30,12 -62,4 Z";
  const arms = Array.from({ length: 6 }, (_, i) => i * 60)
    .map((deg) => {
      const tip = rotatePoint([0, -19], deg);
      const mid = rotatePoint([0, -11], deg);
      const l = rotatePoint([-6, -17], deg);
      const r = rotatePoint([6, -17], deg);
      const at = (p: Point): string => `${n(p[0])},${n(p[1] + 40)}`;
      return `M0,40 L${at(tip)} M${at(l)} L${at(mid)} L${at(r)}`;
    })
    .join(" ");
  const hex = Array.from({ length: 6 }, (_, i) =>
    rotatePoint([0, -5.5], i * 60 + 30),
  ).map(([x, y]) => [x, y + 40] as Point);
  return [
    `<path d="${bandD}" fill="${C.winter}" ${ink(w)}/>`,
    `<path d="M-52,-2 C-26,5 26,5 52,-2" fill="none" stroke="${C.winterLight}" stroke-width="${n(w * 0.45)}" stroke-linecap="round"/>`,
    // ring the charm hangs from,
    `<circle cx="0" cy="12" r="8" fill="none" stroke="${INK}" stroke-width="${n(5 + w)}"/>`,
    `<circle cx="0" cy="12" r="8" fill="none" stroke="${C.silver}" stroke-width="5"/>`,
    // six-point snowflake: ink under-stroke + silver line = outlined arms,
    `<path d="${arms}" fill="none" stroke="${INK}" stroke-width="${n(5 + w)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="${arms}" fill="none" stroke="${C.silver}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<polygon points="${pts(hex)}" fill="${C.silver}" stroke="${C.winterLight}" stroke-width="2"/>`,
  ].join("");
}

/** local-space boxes (incl. outlines), for placement checks and icons */
const DRAWINGS: Record<WearableId, Drawing> = {
  beanie: {
    svg: beanie,
    bounds: { minX: -114, minY: -124, maxX: 114, maxY: 64 },
  },
  "party-hat": {
    svg: partyHat,
    bounds: { minX: -70, minY: -130, maxX: 70, maxY: 22 },
  },
  earmuffs: {
    svg: earmuffs,
    bounds: { minX: -194, minY: -40, maxX: 194, maxY: 90 },
  },
  scarf: { svg: scarf, bounds: { minX: -80, minY: -20, maxX: 80, maxY: 52 } },
  "snowflake-collar": {
    svg: snowflakeCollar,
    bounds: { minX: -66, minY: -16, maxX: 66, maxY: 66 },
  },
};

// ---------------------------------------------------------------- placement

function isWinnerFrame(frame: CharacterImageFrame | PugFrame): boolean {
  return frame === "winner" || frame === "winnerSmall";
}

/** final anchor for this dog, accessory and frame (pose-adjusted) */
export function getAccessoryAnchor(
  character: Character,
  accessory: WearableId,
  frame: CharacterImageFrame | PugFrame,
): AccessoryAnchor {
  const base = PER_CHARACTER_ANCHORS[character][accessory];
  const slot = ACCESSORY_SLOTS[accessory];
  let dy = 0;
  if (isWinnerFrame(frame)) dy = WINNER_SHIFT[character][slot];
  else if (frame === "head" && slot === "neck") dy = HEAD_CROP_NECK_SHIFT;
  const anchor = { ...base, y: base.y + dy };
  return slot === "head"
    ? fitBelowTop(anchor, DRAWINGS[accessory].bounds)
    : anchor;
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
  return {
    minX: Math.min(...corners.map((p) => p[0])),
    minY: Math.min(...corners.map((p) => p[1])),
    maxX: Math.max(...corners.map((p) => p[0])),
    maxY: Math.max(...corners.map((p) => p[1])),
  };
}

/** where the overlay lands in 512x512 frame units (outlines included) */
export function getAccessoryBox(
  character: Character,
  accessory: WearableId,
  frame: CharacterImageFrame | PugFrame,
): Box {
  return boxOf(
    getAccessoryAnchor(character, accessory, frame),
    DRAWINGS[accessory].bounds,
  );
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
  const viewBox = frame === "head" ? HEAD_VIEWBOX : "0 0 512 512";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" aria-hidden="true" focusable="false" style="pointer-events: none" data-accessory="${accessory}">`,
    placed(getAccessoryAnchor(character, accessory, frame), accessory),
    "</svg>",
  ].join("");
}

/** standalone centred preview (picker buttons), viewBox 0 0 120 120 */
export function renderAccessoryIconSvg(accessory: WearableId): string {
  const b = DRAWINGS[accessory].bounds;
  const scale = 100 / Math.max(b.maxX - b.minX, b.maxY - b.minY);
  const x = 60 - ((b.minX + b.maxX) / 2) * scale;
  const y = 60 - ((b.minY + b.maxY) / 2) * scale;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false" style="pointer-events: none" data-accessory="${accessory}">`,
    `<g transform="translate(${n(x)} ${n(y)}) scale(${Math.round(scale * 1000) / 1000})">`,
    DRAWINGS[accessory].svg(4.5 / scale),
    "</g></svg>",
  ].join("");
}
