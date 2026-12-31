import { describe, expect, it } from "vitest";

import {
  ACCESSORY_KEY,
  loadAccessory,
  saveAccessory,
} from "../../src/ts/accessories/storage";

function memoryStorage(init: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(init));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}

const DEC = new Date(2026, 11, 20, 12);
const JUL = new Date(2026, 6, 20, 12);

describe("accessory storage", () => {
  it("round-trips a pick under puggie-accessory", () => {
    const s = memoryStorage();
    saveAccessory("top-hat", s);
    expect(ACCESSORY_KEY).toBe("puggie-accessory");
    expect(s.getItem(ACCESSORY_KEY)).toBe("top-hat");
    expect(loadAccessory(s, DEC)).toBe("top-hat");
  });

  it("drops retired scarf / snowflake-collar picks and removes them", () => {
    for (const old of ["scarf", "snowflake-collar"]) {
      const s = memoryStorage({ [ACCESSORY_KEY]: old });
      expect(loadAccessory(s, DEC), old).toBe("none");
      expect(s.getItem(ACCESSORY_KEY), old).toBeNull();
    }
  });

  it("loads none when out of season, unknown or missing", () => {
    expect(
      loadAccessory(memoryStorage({ [ACCESSORY_KEY]: "beanie" }), JUL),
    ).toBe("none");
    expect(loadAccessory(memoryStorage(), DEC)).toBe("none");
    expect(
      loadAccessory(memoryStorage({ [ACCESSORY_KEY]: "<svg>" }), DEC),
    ).toBe("none");
  });

  it("an out-of-season or unknown value is removed on load (privacy table)", () => {
    const out = memoryStorage({ [ACCESSORY_KEY]: "beanie" });
    loadAccessory(out, JUL);
    expect(out.getItem(ACCESSORY_KEY)).toBeNull();
    const bad = memoryStorage({ [ACCESSORY_KEY]: "<svg>" });
    loadAccessory(bad, DEC);
    expect(bad.getItem(ACCESSORY_KEY)).toBeNull();
    // in season: kept; read-only storage (no removeItem) is fine
    const ok = memoryStorage({ [ACCESSORY_KEY]: "beanie" });
    loadAccessory(ok, DEC);
    expect(ok.getItem(ACCESSORY_KEY)).toBe("beanie");
    expect(loadAccessory({ getItem: () => "beanie" }, JUL)).toBe("none");
  });

  it("saving none removes the key", () => {
    const s = memoryStorage({ [ACCESSORY_KEY]: "beanie" });
    saveAccessory("none", s);
    expect(s.getItem(ACCESSORY_KEY)).toBeNull();
    expect(s.length).toBe(0);
  });

  it("never touches puggie-stats or puggie-progress", () => {
    const init = { "puggie-stats": '{"a":1}', "puggie-progress": '{"b":2}' };
    const s = memoryStorage(init);
    saveAccessory("earmuffs", s);
    loadAccessory(s, DEC);
    saveAccessory("none", s);
    expect(s.getItem("puggie-stats")).toBe(init["puggie-stats"]);
    expect(s.getItem("puggie-progress")).toBe(init["puggie-progress"]);
    expect(s.length).toBe(2);
  });
});
