// Progress badges: definitions and rules (pure, no app imports). Earned
// badges are kept in puggie-stats (store.progress.badges) so they stay earned
// when old history rolls off the caps.
import type { FaSolidIcon } from "../types/font-awesome";
import type { StatsResult } from "../stats/store";

/** what the speed and accuracy badges look at */
export type QualifyInput = Pick<
  StatsResult,
  "mode" | "mode2" | "dur" | "acc" | "wpm"
> & {
  /** unknown for saved history (results don't keep it) */
  funbox?: readonly string[];
  bailedOut?: boolean;
};

export type BadgeContext = {
  /** lifetime finished tests */
  tests: number;
  /** best run of local practice days in a row */
  bestStreak: number;
  /** daily challenge days completed */
  dailyDays: number;
  /** results to check for the speed and accuracy badges */
  results: readonly QualifyInput[];
};

export type BadgeDef = {
  id: string;
  name: string;
  icon: FaSolidIcon;
  requirement: string;
  earned: (ctx: BadgeContext) => boolean;
};

export const MIN_TIME_SECONDS = 30;
export const MIN_WORDS = 25;
export const QUALIFYING_QUOTE_GROUPS: readonly string[] = [
  "medium",
  "long",
  "thicc",
];

/**
 * a test long enough to count for the speed and accuracy badges: time 30s+,
 * words 25+ or a medium, long or thicc quote. Never custom or zen, a funbox
 * or a bailed out run.
 */
export function isQualifying(r: QualifyInput): boolean {
  if (r.bailedOut === true) return false;
  if (r.funbox !== undefined && r.funbox.length > 0) return false;
  const n = Number(r.mode2);
  switch (r.mode) {
    case "time":
      // time 0 is an endless test: count it by how long it ran
      return n >= MIN_TIME_SECONDS || (n === 0 && r.dur >= MIN_TIME_SECONDS);
    case "words":
      return n >= MIN_WORDS;
    case "quote":
      return QUALIFYING_QUOTE_GROUPS.includes(r.mode2);
    default:
      return false;
  }
}

const anyQualifying =
  (pass: (r: QualifyInput) => boolean) =>
  (ctx: BadgeContext): boolean =>
    ctx.results.some((r) => isQualifying(r) && pass(r));

const tests = (n: number) => (ctx: BadgeContext) => ctx.tests >= n;
const plural = (n: number, word: string): string =>
  `${n} ${word}${n === 1 ? "" : "s"}`;

export const BADGES: readonly BadgeDef[] = [
  {
    id: "first-paw",
    name: "first paw",
    icon: "fa-paw",
    requirement: "finish your first test",
    earned: tests(1),
  },
  {
    id: "warming-up",
    name: "warming up",
    icon: "fa-fire",
    requirement: `finish ${plural(15, "test")}`,
    earned: tests(15),
  },
  {
    id: "regular",
    name: "regular",
    icon: "fa-mug-hot",
    requirement: `finish ${plural(60, "test")}`,
    earned: tests(60),
  },
  {
    id: "paw-parade",
    name: "paw parade",
    icon: "fa-flag-checkered",
    requirement: `finish ${plural(200, "test")}`,
    earned: tests(200),
  },
  {
    id: "three-in-a-row",
    name: "three in a row",
    icon: "fa-calendar-check",
    requirement: "practice 3 days in a row",
    earned: (ctx) => ctx.bestStreak >= 3,
  },
  {
    id: "week-of-walks",
    name: "week of walks",
    icon: "fa-dog",
    requirement: "practice 7 days in a row",
    earned: (ctx) => ctx.bestStreak >= 7,
  },
  {
    id: "daily-debut",
    name: "daily debut",
    icon: "fa-calendar-day",
    requirement: "finish a daily challenge",
    earned: (ctx) => ctx.dailyDays >= 1,
  },
  {
    id: "daily-regular",
    name: "daily regular",
    icon: "fa-calendar-week",
    requirement: "finish the daily challenge on 7 days",
    earned: (ctx) => ctx.dailyDays >= 7,
  },
  {
    id: "steady-paws",
    name: "steady paws",
    icon: "fa-bullseye",
    requirement: "98% accuracy or more on a full test",
    earned: anyQualifying((r) => r.acc >= 98),
  },
  {
    id: "flawless",
    name: "flawless",
    icon: "fa-gem",
    requirement: "100% accuracy on a full test",
    earned: anyQualifying((r) => r.acc >= 100),
  },
  {
    id: "speedy-paws",
    name: "speedy paws",
    icon: "fa-bolt",
    requirement: "60 wpm with 95% accuracy on a full test",
    earned: anyQualifying((r) => r.wpm >= 60 && r.acc >= 95),
  },
  {
    id: "flying-paws",
    name: "flying paws",
    icon: "fa-feather-alt",
    requirement: "90 wpm with 95% accuracy on a full test",
    earned: anyQualifying((r) => r.wpm >= 90 && r.acc >= 95),
  },
];

/** "a full test", spelled out under the badge grid */
export const FULL_TEST_NOTE =
  "a full test is time 30 or longer, words 25 or more, or a medium, long or thicc quote, with no funbox. custom and zen don't count.";

export function badgeById(id: string): BadgeDef | undefined {
  return BADGES.find((b) => b.id === id);
}

/** ids of the badges `ctx` earns, in BADGES order */
export function earnedBadges(ctx: BadgeContext): string[] {
  return BADGES.filter((b) => b.earned(ctx)).map((b) => b.id);
}
