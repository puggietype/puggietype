import type { PlayerColor } from "../protocol";

// static class names so tailwind picks them up
export const PLAYER_BG: Record<PlayerColor, string> = {
  opp1: "bg-opp1",
  opp2: "bg-opp2",
  opp3: "bg-opp3",
  opp4: "bg-opp4",
  opp5: "bg-opp5",
  opp6: "bg-opp6",
  opp7: "bg-opp7",
  opp8: "bg-opp8",
  opp9: "bg-opp9",
  opp10: "bg-opp10",
  opp11: "bg-opp11",
  opp12: "bg-opp12",
  opp13: "bg-opp13",
  opp14: "bg-opp14",
  opp15: "bg-opp15",
  opp16: "bg-opp16",
};

export const PLAYER_TEXT: Record<PlayerColor, string> = {
  opp1: "text-opp1",
  opp2: "text-opp2",
  opp3: "text-opp3",
  opp4: "text-opp4",
  opp5: "text-opp5",
  opp6: "text-opp6",
  opp7: "text-opp7",
  opp8: "text-opp8",
  opp9: "text-opp9",
  opp10: "text-opp10",
  opp11: "text-opp11",
  opp12: "text-opp12",
  opp13: "text-opp13",
  opp14: "text-opp14",
  opp15: "text-opp15",
  opp16: "text-opp16",
};

/** a player's bg class; an unknown color (newer server) gets the neutral sub color, never a crash */
export function playerBg(color: string | undefined): string {
  return color !== undefined && Object.hasOwn(PLAYER_BG, color)
    ? PLAYER_BG[color as PlayerColor]
    : "bg-sub";
}

/** a player's text class; an unknown color gets the neutral sub color */
export function playerText(color: string | undefined): string {
  return color !== undefined && Object.hasOwn(PLAYER_TEXT, color)
    ? PLAYER_TEXT[color as PlayerColor]
    : "text-sub";
}

export function ordinal(n: number): string {
  const suffix =
    n % 100 >= 11 && n % 100 <= 13
      ? "th"
      : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

export const LANGUAGES = [
  "english",
  "english_1k",
  "english_5k",
  "english_10k",
  "spanish",
  "french",
  "german",
  "portuguese",
] as const;

export function settingsSummary(s: {
  mode: "time" | "words";
  mode2: number;
  punctuation: boolean;
  numbers: boolean;
  language: string;
}): string {
  const parts = [
    s.language.replace(/_/g, " "),
    s.mode === "time" ? `${s.mode2}s` : `${s.mode2} words`,
  ];
  if (s.punctuation) parts.push("punctuation");
  if (s.numbers) parts.push("numbers");
  return parts.join(" · ");
}

/** main-colour call to action that keeps Button's hover/focus behaviour */
export const PRIMARY_BUTTON =
  "[--themable-button-bg:var(--main-color)] [--themable-button-text:var(--bg-color)]";

/** green "ready" state of the big ready buttons */
export const READY_BUTTON =
  "[--themable-button-bg:var(--opp2)] [--themable-button-text:var(--bg-color)]";
