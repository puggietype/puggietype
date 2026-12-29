// Dev-only: a believable personal stats history for QA and screenshots.
// Deterministic (fixed PRNG seed) so screenshots stay stable between runs.
import {
  addResult,
  emptyStats,
  KeyTotals,
  StatsMode,
  StatsResult,
  StatsStore,
} from "../stats/store";

const DAY = 86_400_000;
const SLOTS: [StatsMode, string, number][] = [
  ["time", "15", 15],
  ["time", "30", 30],
  ["time", "30", 30],
  ["time", "60", 60],
  ["time", "120", 120],
  ["words", "10", 6],
  ["words", "25", 16],
  ["words", "50", 33],
  ["quote", "medium", 40],
  ["custom", "custom", 25],
];
// days ago with no practice: an 8-day current streak, older gaps
const SKIPPED = new Set([8, 9, 13, 17, 18, 19, 24, 30, 31, 36, 40, 41]);
const WEAK: Record<string, number> = { q: 0.18, z: 0.14, x: 0.11, b: 0.08 };

function prng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1_103_515_245 + 12_345) % 2_147_483_648;
    return s / 2_147_483_648;
  };
}

/** ~120 results over 45 days ending today, with a streak, bests and weak keys */
export function buildSeedStats(now = Date.now(), count = 120): StatsStore {
  const rand = prng(42);
  const days: number[] = [];
  for (let ago = 44; ago >= 0; ago--) {
    if (!SKIPPED.has(ago)) days.push(ago);
  }
  let store = emptyStats();
  for (let i = 0; i < count; i++) {
    const ago = days[Math.floor((i / count) * days.length)] ?? 0;
    const start = new Date(now - ago * DAY);
    start.setHours(18, 0, 0, 0);
    const t = Math.min(now - (count - i) * 1000, start.getTime() + i * 60_000);
    const [mode, mode2, dur] = SLOTS[Math.floor(rand() * SLOTS.length)] ?? [
      "time",
      "30",
      30,
    ];
    const wpm =
      Math.round((48 + (i / count) * 22 + (rand() - 0.5) * 12) * 100) / 100;
    const acc =
      Math.round(Math.min(100, 91 + (i / count) * 5 + rand() * 3) * 100) / 100;
    const result: StatsResult = {
      t,
      mode,
      mode2,
      lang: "english",
      punc: rand() < 0.15,
      num: false,
      wpm,
      raw: Math.round(wpm * 1.06 * 100) / 100,
      acc,
      con: Math.round((70 + rand() * 20) * 100) / 100,
      dur,
    };
    const keys: KeyTotals = {};
    for (const c of "etaoinshrdlucmfwypvbgkqjxz") {
      const typed = Math.round(dur * (c in WEAK ? 0.4 : 2) * (0.5 + rand()));
      const missRate = WEAK[c] ?? 0.02;
      keys[c] = [typed, Math.round(typed * missRate * (0.5 + rand()))];
    }
    store = addResult(store, result, keys);
  }
  return store;
}
