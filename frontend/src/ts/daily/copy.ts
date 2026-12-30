// Daily challenge UI copy. Lowercase, like the rest of the test/stats UI.
import { formatCountdown, msUntilNextUtcDay } from "./picker";

export const dailyCopy = {
  title: "daily challenge",
  bestToday: "best today",
  attempt: (n: number): string => `attempt ${n}`,
  attempts: (n: number): string => `${n} attempt${n === 1 ? "" : "s"}`,
  newBest: "new best today!",
  ready: "a new daily challenge is ready",
  playNew: "play new daily",
  tryAgain: "try again",
  leave: "leave daily",
  keepStats: "keep stats",
  session:
    "saved for this session only. turn on keep stats on this device to save your daily bests, streak and test history here.",
  completed: "dailies completed",
  streak: "daily streak",
  streakHint: "UTC days in a row with a daily",
  nextAt: (time: string): string => `new daily at ${time} your time`,
  today: "today",
  playToday: "play today's daily",
  days: (n: number): string => `${n} day${n === 1 ? "" : "s"}`,
} as const;

/** "4:00 PM" in the player's own time zone */
export function formatLocalTime(ms: number, locale?: string): string {
  return new Date(ms).toLocaleTimeString(locale, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** { countdown: "next in 5h 12m", time: "4:00 PM your time" } */
export function nextDailyParts(
  nowMs: number,
  locale?: string,
): { countdown: string; time: string } {
  const ms = msUntilNextUtcDay(nowMs);
  return {
    countdown: `next in ${formatCountdown(ms)}`,
    time: `${formatLocalTime(nowMs + ms, locale)} your time`,
  };
}

/** "next in 5h 12m · 4:00 PM your time" */
export function nextDailyText(nowMs: number, locale?: string): string {
  const { countdown, time } = nextDailyParts(nowMs, locale);
  return `${countdown} · ${time}`;
}
