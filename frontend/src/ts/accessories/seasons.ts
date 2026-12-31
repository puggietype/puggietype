/**
 * Seasonal dog accessories: which seasons exist and what each unlocks. Pure
 * data + date maths (no imports) so the protocol can share ACCESSORY_IDS.
 * Seasons use the player's local calendar day.
 */
export const ACCESSORY_IDS = [
  "none",
  "beanie",
  "scarf",
  "party-hat",
  "earmuffs",
  "snowflake-collar",
] as const;
export type AccessoryId = (typeof ACCESSORY_IDS)[number];
export const DEFAULT_ACCESSORY: AccessoryId = "none";

export type AccessoryDefinition = {
  id: Exclude<AccessoryId, "none">;
  label: string;
  slot: "head" | "neck";
};

export type SeasonDefinition = {
  id: string;
  name: string;
  /** [month 1-12, day 1-31], inclusive */
  startMonthDay: readonly [number, number];
  /** [month 1-12, day 1-31], inclusive; before start = wraps the new year */
  endMonthDay: readonly [number, number];
  accessories: readonly AccessoryDefinition[];
};

export const SEASONS: readonly SeasonDefinition[] = [
  {
    id: "winter-new-year",
    name: "Winter",
    startMonthDay: [12, 1],
    endMonthDay: [1, 31],
    accessories: [
      { id: "beanie", label: "beanie", slot: "head" },
      { id: "scarf", label: "scarf", slot: "neck" },
      { id: "party-hat", label: "party hat", slot: "head" },
      { id: "earmuffs", label: "earmuffs", slot: "head" },
      { id: "snowflake-collar", label: "snowflake collar", slot: "neck" },
    ],
  },
];

/** month*100 + day, so calendar days compare as numbers */
function dayKey([month, day]: readonly [number, number]): number {
  return month * 100 + day;
}

export function isSeasonActive(
  season: SeasonDefinition,
  now: Date = new Date(),
): boolean {
  const today = dayKey([now.getMonth() + 1, now.getDate()]);
  const start = dayKey(season.startMonthDay);
  const end = dayKey(season.endMonthDay);
  // same-year range, e.g. [3,1]..[5,31]
  if (start <= end) return today >= start && today <= end;
  // wraps the new year, e.g. [12,1]..[1,31]
  return today >= start || today <= end;
}

export function getActiveSeason(
  now: Date = new Date(),
): SeasonDefinition | undefined {
  return SEASONS.find((s) => isSeasonActive(s, now));
}

export function getActiveAccessories(
  now: Date = new Date(),
): readonly AccessoryDefinition[] {
  return getActiveSeason(now)?.accessories ?? [];
}

/** a stored/received id if it's wearable today, else "none" */
export function resolveAccessory(
  stored: string | null | undefined,
  now: Date = new Date(),
): AccessoryId {
  if (stored === null || stored === undefined) return DEFAULT_ACCESSORY;
  const match = getActiveAccessories(now).find((a) => a.id === stored);
  return match?.id ?? DEFAULT_ACCESSORY;
}
