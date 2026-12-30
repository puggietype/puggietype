// Personal stats UI copy. Lowercase; says "saved on your device" and never
// claims more than that (see __tests__/stats/copy.spec.ts).
export const statsCopy = {
  title: "your stats",
  note: "saved on your device. only tests you finish here are counted.",
  optIn: {
    label: "keep stats on this device",
    off: "off",
    on: "on",
    offEmpty:
      "stats are off. turn on keep stats on this device and the tests you finish here are saved on your device.",
    offNotice:
      "stats are off. new tests aren't saved. your saved stats stay until you reset them.",
  },
  empty: "no tests yet. finish a test and your stats show up here.",
  unreadable:
    "the stats saved on this device can't be read by this version, so new tests aren't saved. they're kept as they are. reset my stats to delete them and start over.",
  start: "start a test",
  tiles: {
    tests: "tests",
    timeTyping: "time typing",
    avgWpm: "avg wpm (last 10)",
    bestWpm: "best wpm",
    avgAcc: "avg acc (last 10)",
    streak: "current streak",
    tilesLabel: "summary",
  },
  speed: { title: "speed", unit: "wpm", rolling: "average of 10" },
  accuracy: { title: "accuracy", unit: "%", rolling: "average of 10" },
  filters: {
    mode: "mode",
    range: "range",
    modes: {
      all: "all",
      time: "time",
      words: "words",
      quote: "quote",
      custom: "custom",
    },
    ranges: { 25: "last 25", 100: "last 100", all: "all" },
  },
  showTable: "show as table",
  showChart: "show as chart",
  noFiltered: "no tests match these filters.",
  bests: {
    title: "bests",
    noTest: "no test yet",
    start: (label: string): string => `start ${label}`,
    punctuation: "punctuation",
    numbers: "numbers",
  },
  accountBests: "account bests",
  weakKeys: {
    title: "weak keys",
    basedOn: (n: number): string =>
      `based on ${n.toLocaleString("en-US")} characters typed on this device.`,
    none: "type a bit more to see your weak keys.",
    missed: (pct: number): string => `${pct}% missed`,
  },
  streak: {
    title: "streak",
    current: "current",
    currentHint: "days in a row with any test",
    best: "best",
    last30: "days active in the last 30",
    strip: "last 30 days",
    days: (n: number): string => `${n} day${n === 1 ? "" : "s"}`,
  },
  recent: {
    title: "recent tests",
    caption: "your last 10 tests, newest first",
    cols: ["when", "mode", "wpm", "raw", "accuracy", "consistency"],
  },
  reset: {
    button: "reset my stats",
    title: "reset my stats",
    text: "Delete your stats saved on this device? This removes your test history, bests, daily challenge bests, weak keys, streak, level and badges. It can't be undone. Your keep stats on this device choice stays as it is.",
    confirm: "reset",
    done: "your stats were reset",
  },
} as const;
