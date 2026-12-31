import { describe, expect, it } from "vitest";

import {
  compactRows,
  compactSummary,
  isCompactRace,
  liveRanks,
  nearestDogsNote,
  nearestOpponents,
  NEAREST_OPPONENTS,
  rankOrder,
} from "../../src/ts/multiplayer/nearest-players";

type P = { id: string; finished: boolean; place?: number };
type Pr = { finished: boolean; wordIndex: number; charIndex: number };

const players = (n: number): P[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, finished: false }));

/** p0 furthest ahead, then p1, ... (word index n - i) */
const ladder = (ps: P[]): Map<string, Pr> =>
  new Map(
    ps.map((p, i) => [
      p.id,
      { finished: false, wordIndex: ps.length - i, charIndex: 0 },
    ]),
  );

const ids = (xs: { id: string }[]): string[] => xs.map((x) => x.id);

describe("nearest players", () => {
  it("compact only above 8", () => {
    expect(NEAREST_OPPONENTS).toBe(7);
    expect(isCompactRace(8)).toBe(false);
    expect(isCompactRace(9)).toBe(true);
  });

  it("8 or fewer: every opponent, slot order, untouched", () => {
    const ps = players(8);
    const out = nearestOpponents(ps, "p7", ladder(ps));
    expect(ids(out)).toEqual(["p0", "p1", "p2", "p3", "p4", "p5", "p6"]);
  });

  it("over 8 with no progress: first 7 opponents by slot", () => {
    const ps = players(16);
    expect(ids(nearestOpponents(ps, "p3", new Map()))).toEqual([
      "p0",
      "p1",
      "p2",
      "p4",
      "p5",
      "p6",
      "p7",
    ]);
  });

  it("over 8: the 7 nearest by rank, in slot order", () => {
    const ps = players(16);
    // p8 is 9th; nearest: p5..p7 ahead, p9..p11 behind, tie -> ahead (p4)
    expect(ids(nearestOpponents(ps, "p8", ladder(ps)))).toEqual([
      "p4",
      "p5",
      "p6",
      "p7",
      "p9",
      "p10",
      "p11",
    ]);
  });

  it("leader and last get the 7 right behind / ahead", () => {
    const ps = players(16);
    expect(ids(nearestOpponents(ps, "p0", ladder(ps)))).toEqual([
      "p1",
      "p2",
      "p3",
      "p4",
      "p5",
      "p6",
      "p7",
    ]);
    expect(ids(nearestOpponents(ps, "p15", ladder(ps)))).toEqual([
      "p8",
      "p9",
      "p10",
      "p11",
      "p12",
      "p13",
      "p14",
    ]);
  });

  it("spectator (not in the room): first 7 by slot", () => {
    const ps = players(12);
    expect(nearestOpponents(ps, undefined, ladder(ps))).toHaveLength(7);
    expect(ids(nearestOpponents(ps, "zz", ladder(ps)))[0]).toBe("p0");
  });

  it("rank: finished first by place, then word, char; ties keep slots", () => {
    const ps: P[] = [
      { id: "a", finished: false },
      { id: "b", finished: true, place: 2 },
      { id: "c", finished: true, place: 1 },
      { id: "d", finished: false },
      { id: "e", finished: false },
    ];
    const pr = new Map<string, Pr>([
      ["a", { finished: false, wordIndex: 3, charIndex: 1 }],
      ["d", { finished: false, wordIndex: 3, charIndex: 4 }],
    ]);
    expect(ids(rankOrder(ps, pr))).toEqual(["c", "b", "d", "a", "e"]);
    expect([...liveRanks(ps, pr)]).toEqual([
      ["c", 1],
      ["b", 2],
      ["d", 3],
      ["a", 4],
      ["e", 5],
    ]);
  });

  it("compactRows: me + 7 nearest, by rank, with ranks", () => {
    const ps = players(16);
    const { rows, myRank, total } = compactRows(ps, "p3", ladder(ps));
    expect(rows).toHaveLength(8);
    expect(rows.map((r) => r.player.id)).toEqual([
      "p0",
      "p1",
      "p2",
      "p3",
      "p4",
      "p5",
      "p6",
      "p7",
    ]);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(myRank).toBe(4);
    expect(total).toBe(16);
  });

  it("summary and dog note copy", () => {
    expect(compactSummary(4, 16, 8)).toBe(
      "your place #4 of 16 · showing nearest 8",
    );
    expect(compactSummary(4, 16, 8, true)).toBe("you're #4 of 16 · nearest 8");
    expect(compactSummary(undefined, 16, 8)).toBe("showing 8 of 16");
    expect(compactSummary(undefined, 16, 8, true)).toBe("showing 8 of 16");
    expect(nearestDogsNote(7, 15)).toBe("showing 7 nearest of 15");
  });
});
