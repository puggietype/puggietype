import { MAX_PLAYERS } from "./protocol";

/** opponents shown in a compact (>8 players) race: the dog strip's limit */
export const NEAREST_OPPONENTS = MAX_PLAYERS - 1;

type RacePlayer = { id: string; finished: boolean; place?: number };
type RaceProgress = { finished: boolean; wordIndex: number; charIndex: number };

/** more than an 8-player room: the race view shows only the nearest players */
export function isCompactRace(playerCount: number): boolean {
  return playerCount > MAX_PLAYERS;
}

function sortKey(
  p: RacePlayer,
  progress: ReadonlyMap<string, RaceProgress>,
): [number, number, number, number] {
  const pr = progress.get(p.id);
  return [
    pr?.finished === true || p.finished ? 1 : 0,
    p.place === undefined ? 0 : -p.place,
    pr?.wordIndex ?? 0,
    pr?.charIndex ?? 0,
  ];
}

/**
 * Players by live rank: finished first (by place), then word, then char. Ties keep slot
 * order (so before any progress this is the slot order).
 */
export function rankOrder<T extends RacePlayer>(
  players: readonly T[],
  progress: ReadonlyMap<string, RaceProgress>,
): T[] {
  const keys = new Map(players.map((p) => [p.id, sortKey(p, progress)]));
  return [...players].sort((a, b) => {
    const ka = keys.get(a.id) ?? [];
    const kb = keys.get(b.id) ?? [];
    for (let i = 0; i < ka.length; i++) {
      const d = (kb[i] ?? 0) - (ka[i] ?? 0);
      if (d !== 0) return d;
    }
    return 0;
  });
}

/** live rank per id (1-based); a finished player's server place wins */
export function liveRanks(
  players: readonly RacePlayer[],
  progress: ReadonlyMap<string, RaceProgress>,
): Map<string, number> {
  return new Map(
    rankOrder(players, progress).map((p, i) => {
      const live = i + 1;
      return [p.id, p.place ?? live];
    }),
  );
}

function hasAnyProgress(
  players: readonly RacePlayer[],
  progress: ReadonlyMap<string, RaceProgress>,
): boolean {
  return players.some((p) => {
    const pr = progress.get(p.id);
    return (
      p.finished ||
      (pr !== undefined &&
        (pr.finished || pr.wordIndex > 0 || pr.charIndex > 0))
    );
  });
}

/**
 * Opponents to show in the race view, in slot order (so rows and dogs don't
 * jump around). Up to 8 players: every opponent, unchanged. Over 8: the
 * `count` opponents nearest to `myId` by live rank (a tie in distance goes to
 * the one ahead), or the first `count` by slot until any progress arrives.
 */
export function nearestOpponents<T extends RacePlayer>(
  players: readonly T[],
  myId: string | undefined,
  progress: ReadonlyMap<string, RaceProgress>,
  count: number = NEAREST_OPPONENTS,
): T[] {
  const others = players.filter((p) => p.id !== myId);
  if (!isCompactRace(players.length)) return others;
  const meIn = players.some((p) => p.id === myId);
  if (!meIn || !hasAnyProgress(players, progress)) {
    return others.slice(0, count);
  }
  const order = rankOrder(players, progress);
  const myIndex = order.findIndex((p) => p.id === myId);
  const picked = new Set(
    order
      .map((p, i) => ({ id: p.id, i }))
      .filter((r) => r.id !== myId)
      .sort((a, b) => {
        const d = Math.abs(a.i - myIndex) - Math.abs(b.i - myIndex);
        return d !== 0 ? d : a.i - b.i;
      })
      .slice(0, count)
      .map((r) => r.id),
  );
  return others.filter((p) => picked.has(p.id));
}

export type CompactRow<T> = { player: T; rank: number };

/**
 * Compact progress bars (>8 players): you plus your nearest opponents, by
 * live rank, each with its rank. `myRank` is undefined if you aren't racing.
 */
export function compactRows<T extends RacePlayer>(
  players: readonly T[],
  myId: string | undefined,
  progress: ReadonlyMap<string, RaceProgress>,
  count: number = NEAREST_OPPONENTS,
): { rows: CompactRow<T>[]; myRank: number | undefined; total: number } {
  const ranks = liveRanks(players, progress);
  const near = new Set(
    nearestOpponents(players, myId, progress, count).map((p) => p.id),
  );
  const rows = rankOrder(players, progress)
    .filter((p) => p.id === myId || near.has(p.id))
    .map((player) => ({ player, rank: ranks.get(player.id) ?? 0 }));
  return {
    rows,
    myRank: myId === undefined ? undefined : ranks.get(myId),
    total: players.length,
  };
}

/** the quiet line under the compact bars; `short` fits one line on phones */
export function compactSummary(
  myRank: number | undefined,
  total: number,
  shown: number,
  short = false,
): string {
  if (myRank === undefined) return `showing ${shown} of ${total}`;
  return short
    ? `you're #${myRank} of ${total} · nearest ${shown}`
    : `your place #${myRank} of ${total} · showing nearest ${shown}`;
}

/** the quiet line under the compact dog strip */
export function nearestDogsNote(shown: number, opponents: number): string {
  return `showing ${shown} nearest of ${opponents}`;
}
