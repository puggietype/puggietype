// Daily challenge: pure display helpers (no app imports).
import { previousUtcDay } from "./picker";

/** "84 WPM · 98%" */
export function formatDailyBest(best: { wpm: number; acc: number }): string {
  return `${Math.round(best.wpm)} WPM · ${Math.floor(best.acc)}%`;
}

/**
 * consecutive UTC days with a daily played, ending today (or yesterday, so
 * the streak isn't lost before today's is played)
 */
export function dailyStreak(days: Iterable<string>, today: string): number {
  const set = new Set(days);
  let day = set.has(today) ? today : previousUtcDay(today);
  let streak = 0;
  while (set.has(day)) {
    streak++;
    day = previousUtcDay(day);
  }
  return streak;
}
