// Progress levels and badges UI copy. Lowercase and plain.
import { badgeById } from "./badges";
import type { ProgressGain } from "./progress";

const count = (n: number): string => n.toLocaleString("en-US");

export const progressCopy = {
  title: "progress",
  level: (n: number): string => `level ${count(n)}`,
  tests: (n: number): string =>
    `${count(n)} test${n === 1 ? "" : "s"} finished`,
  toNext: (done: number, needed: number, next: number): string =>
    `${count(done)} of ${count(needed)} tests to level ${count(next)}`,
  barLabel: (next: number): string => `progress to level ${count(next)}`,
  badges: "badges",
  badgesCount: (earned: number, total: number): string =>
    `${earned} of ${total} earned`,
  earned: "earned",
  locked: "locked",
  showAll: (total: number): string => `show all ${total} badges`,
  showFewer: "show fewer badges",
  levelReached: (n: number): string => `level ${count(n)} reached`,
  badgeEarnedLabel: (n: number): string =>
    `${n === 1 ? "badge" : "badges"} earned:`,
  badgeEarned: (names: string[]): string =>
    `${progressCopy.badgeEarnedLabel(names.length)} ${names.join(", ")}`,
} as const;

/** the result screen line, e.g. "level 3 reached · badge earned: flawless" */
export function gainText(gain: ProgressGain): string {
  const parts: string[] = [];
  if (gain.level !== undefined) {
    parts.push(progressCopy.levelReached(gain.level));
  }
  const names = gain.badges
    .map((id) => badgeById(id)?.name)
    .filter((n): n is string => n !== undefined);
  if (names.length > 0) parts.push(progressCopy.badgeEarned(names));
  return parts.join(" · ");
}
