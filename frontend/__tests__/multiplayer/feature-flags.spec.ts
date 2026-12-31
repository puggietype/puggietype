import { describe, expect, it } from "vitest";

import {
  DEFAULT_OFF_FLAGS,
  FEATURE_FLAGS,
  FLAGS_SESSION_KEY,
  parseFlagList,
  resolveFlags,
  URL_LOCKED_IN_PROD_FLAGS,
} from "../../src/ts/multiplayer/feature-flags";

type MemoryStorage = Pick<Storage, "getItem" | "setItem" | "removeItem"> & {
  data: Map<string, string>;
};

function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe("feature flags", () => {
  it("default: every flag on incl. personalStats (prod: no VITE_FLAGS, no ?flags)", () => {
    const flags = resolveFlags("", memoryStorage(), undefined);
    expect([...flags].sort()).toEqual([...FEATURE_FLAGS].sort());
    expect(DEFAULT_OFF_FLAGS).toEqual([]);
    expect(flags.has("personalStats")).toBe(true);
    expect(flags.has("quickMatch")).toBe(true);
    expect(flags.has("report")).toBe(true);
    expect(flags.has("characterSelect")).toBe(true);
    expect(flags.has("opponentDogs")).toBe(true);
    expect(flags.has("openRooms")).toBe(true);
    expect(flags.has("quickChat")).toBe(true);
    expect(flags.has("ghostRace")).toBe(true);
    expect(flags.has("resultCards")).toBe(true);
    expect(flags.has("dailyChallenge")).toBe(true);
    expect(flags.has("privateRooms16")).toBe(true);
  });

  it("resultCards is on by default, off via ?flags=none or a list without it", () => {
    expect(FEATURE_FLAGS).toContain("resultCards");
    expect(
      resolveFlags("", memoryStorage(), undefined).has("resultCards"),
    ).toBe(true);
    expect(resolveFlags("", memoryStorage(), "").has("resultCards")).toBe(true);
    expect(
      resolveFlags("?flags=default", memoryStorage(), undefined).has(
        "resultCards",
      ),
    ).toBe(true);
    expect(
      resolveFlags("?flags=none", memoryStorage(), undefined).has(
        "resultCards",
      ),
    ).toBe(false);
    expect(resolveFlags("", memoryStorage(), "none").has("resultCards")).toBe(
      false,
    );
    expect(
      resolveFlags("?flags=quickMatch", memoryStorage(), undefined).has(
        "resultCards",
      ),
    ).toBe(false);
    expect(
      resolveFlags("", memoryStorage(), "quickMatch").has("resultCards"),
    ).toBe(false);
    expect(
      resolveFlags("?flags=quickMatch,resultCards", memoryStorage(), undefined),
    ).toEqual(new Set(["quickMatch", "resultCards"]));
    expect(
      resolveFlags("", memoryStorage(), "resultCards").has("resultCards"),
    ).toBe(true);
  });

  it("dailyChallenge is on by default, off via ?flags=none or a list without it", () => {
    expect(FEATURE_FLAGS).toContain("dailyChallenge");
    expect(
      resolveFlags("", memoryStorage(), undefined).has("dailyChallenge"),
    ).toBe(true);
    expect(resolveFlags("", memoryStorage(), "").has("dailyChallenge")).toBe(
      true,
    );
    expect(
      resolveFlags("?flags=default", memoryStorage(), undefined).has(
        "dailyChallenge",
      ),
    ).toBe(true);
    expect(
      resolveFlags("?flags=none", memoryStorage(), undefined).has(
        "dailyChallenge",
      ),
    ).toBe(false);
    expect(
      resolveFlags("", memoryStorage(), "none").has("dailyChallenge"),
    ).toBe(false);
    expect(
      resolveFlags("?flags=quickMatch", memoryStorage(), undefined).has(
        "dailyChallenge",
      ),
    ).toBe(false);
    expect(
      resolveFlags("", memoryStorage(), "quickMatch").has("dailyChallenge"),
    ).toBe(false);
    expect(
      resolveFlags(
        "?flags=quickMatch,dailyChallenge",
        memoryStorage(),
        undefined,
      ),
    ).toEqual(new Set(["quickMatch", "dailyChallenge"]));
    expect(
      resolveFlags("", memoryStorage(), "dailyChallenge").has("dailyChallenge"),
    ).toBe(true);
  });

  it("ghostRace is on by default, off via ?flags=none or a list without it", () => {
    expect(FEATURE_FLAGS).toContain("ghostRace");
    expect(resolveFlags("", memoryStorage(), undefined).has("ghostRace")).toBe(
      true,
    );
    expect(resolveFlags("", memoryStorage(), "").has("ghostRace")).toBe(true);
    expect(
      resolveFlags("?flags=default", memoryStorage(), undefined).has(
        "ghostRace",
      ),
    ).toBe(true);
    expect(
      resolveFlags("?flags=none", memoryStorage(), undefined).has("ghostRace"),
    ).toBe(false);
    expect(resolveFlags("", memoryStorage(), "none").has("ghostRace")).toBe(
      false,
    );
    expect(
      resolveFlags("?flags=quickMatch", memoryStorage(), undefined).has(
        "ghostRace",
      ),
    ).toBe(false);
    expect(
      resolveFlags("?flags=quickMatch,ghostRace", memoryStorage(), undefined),
    ).toEqual(new Set(["quickMatch", "ghostRace"]));
    expect(
      resolveFlags("", memoryStorage(), "ghostRace").has("ghostRace"),
    ).toBe(true);
  });

  it("?flags=none still turns quickMatch and report off (kill switch)", () => {
    const flags = resolveFlags("?flags=none", memoryStorage(), undefined);
    expect(flags.has("quickMatch")).toBe(false);
    expect(flags.has("report")).toBe(false);
  });

  it("quickMatch and report turn on only when listed", () => {
    const flags = resolveFlags(
      "?flags=openRooms,quickMatch,report",
      memoryStorage(),
      undefined,
    );
    expect([...flags].sort()).toEqual(["openRooms", "quickMatch", "report"]);
  });

  it("privateNicknames is on by default, off via ?flags=none", () => {
    expect(FEATURE_FLAGS).toContain("privateNicknames");
    expect(DEFAULT_OFF_FLAGS).not.toContain("privateNicknames");
    expect(
      resolveFlags("", memoryStorage(), undefined).has("privateNicknames"),
    ).toBe(true);
    expect(
      resolveFlags("?flags=none", memoryStorage(), undefined).has(
        "privateNicknames",
      ),
    ).toBe(false);
  });

  it("quickChat is on by default, off via ?flags=none or a list without it", () => {
    expect(FEATURE_FLAGS).toContain("quickChat");
    expect(resolveFlags("", memoryStorage(), undefined).has("quickChat")).toBe(
      true,
    );
    expect(
      resolveFlags("?flags=none", memoryStorage(), undefined).has("quickChat"),
    ).toBe(false);
    expect(
      resolveFlags("?flags=report", memoryStorage(), undefined).has(
        "quickChat",
      ),
    ).toBe(false);
    expect(
      resolveFlags("?flags=quickChat", memoryStorage(), undefined).has(
        "quickChat",
      ),
    ).toBe(true);
  });

  it("raceAgain is on by default, off via ?flags=none or a list without it", () => {
    expect(FEATURE_FLAGS).toContain("raceAgain");
    expect(DEFAULT_OFF_FLAGS).not.toContain("raceAgain");
    const has = (search: string): boolean =>
      resolveFlags(search, memoryStorage(), undefined).has("raceAgain");
    expect(has("")).toBe(true);
    expect(has("?flags=none")).toBe(false);
    expect(has("?flags=quickChat")).toBe(false);
    expect(has("?flags=raceAgain")).toBe(true);
  });

  it("personalStats is on by default, off via ?flags=none, a list without it or VITE_FLAGS without it", () => {
    for (const prod of [true, false]) {
      expect(
        resolveFlags("", memoryStorage(), undefined, prod).has("personalStats"),
      ).toBe(true);
      expect(
        resolveFlags("?flags=none", memoryStorage(), undefined, prod).has(
          "personalStats",
        ),
      ).toBe(false);
      expect(
        resolveFlags("?flags=ghostRace", memoryStorage(), undefined, prod).has(
          "personalStats",
        ),
      ).toBe(false);
      expect(
        resolveFlags("", memoryStorage(), "ghostRace", prod).has(
          "personalStats",
        ),
      ).toBe(false);
      expect(
        resolveFlags("", memoryStorage(), "none", prod).has("personalStats"),
      ).toBe(false);
      // naming it keeps it on, in prod too (the URL lock only guards default-off flags)
      expect(
        resolveFlags(
          "?flags=personalStats,ghostRace",
          memoryStorage(),
          undefined,
          prod,
        ),
      ).toEqual(new Set(["personalStats", "ghostRace"]));
      expect(
        resolveFlags("?flags=personalStats", memoryStorage(), undefined, prod),
      ).toEqual(new Set(["personalStats"]));
      expect(
        resolveFlags(
          "",
          memoryStorage({ [FLAGS_SESSION_KEY]: "personalStats,quickChat" }),
          undefined,
          prod,
        ),
      ).toEqual(new Set(["personalStats", "quickChat"]));
    }
  });

  it("default set is FEATURE_FLAGS minus DEFAULT_OFF_FLAGS", () => {
    const expected = FEATURE_FLAGS.filter(
      (f) => !DEFAULT_OFF_FLAGS.includes(f),
    );
    expect([...resolveFlags("", memoryStorage(), undefined)]).toEqual(expected);
    expect([...resolveFlags("?flags=default", memoryStorage(), "")]).toEqual(
      expected,
    );
  });

  it("every flag (incl. DEFAULT_OFF_FLAGS) turns on when listed", () => {
    for (const flag of FEATURE_FLAGS) {
      expect(
        resolveFlags(`?flags=${flag}`, memoryStorage(), undefined),
      ).toEqual(new Set([flag]));
      expect(resolveFlags("", memoryStorage(), flag)).toEqual(new Set([flag]));
    }
  });

  it("parses known flags only", () => {
    expect(
      parseFlagList("characterSelect, opponentDogs,openRooms,bogus,"),
    ).toEqual(["characterSelect", "opponentDogs", "openRooms"]);
    expect(parseFlagList(null)).toEqual([]);
  });

  it("build-time VITE_FLAGS limits the flags", () => {
    expect([...resolveFlags("", memoryStorage(), "opponentDogs")]).toEqual([
      "opponentDogs",
    ]);
    expect(
      resolveFlags("", memoryStorage(), "opponentDogs").has("openRooms"),
    ).toBe(false);
    expect(resolveFlags("", memoryStorage(), "none").size).toBe(0);
    expect(resolveFlags("", memoryStorage(), "").size).toBe(
      FEATURE_FLAGS.length - DEFAULT_OFF_FLAGS.length,
    );
  });

  it("?flags=<list> limits the tab to those flags and persists", () => {
    const storage = memoryStorage();
    const flags = resolveFlags("?flags=characterSelect", storage, undefined);
    expect([...flags]).toEqual(["characterSelect"]);
    expect(flags.has("openRooms")).toBe(false);
    expect(storage.data.get(FLAGS_SESSION_KEY)).toBe("characterSelect");
    // a later page load without the param keeps the override
    expect([...resolveFlags("", storage, undefined)]).toEqual([
      "characterSelect",
    ]);
  });

  it("?flags=none is a kill switch for the rest of the tab", () => {
    const storage = memoryStorage();
    expect(resolveFlags("?flags=none", storage, undefined).size).toBe(0);
    expect(resolveFlags("", storage, undefined).size).toBe(0);
    // beats the build-time list too
    expect(resolveFlags("", storage, "characterSelect").size).toBe(0);
  });

  it("?flags=default (or any unknown value) clears the override", () => {
    const storage = memoryStorage({ [FLAGS_SESSION_KEY]: "none" });
    expect(resolveFlags("?flags=default", storage, undefined).size).toBe(
      FEATURE_FLAGS.length - DEFAULT_OFF_FLAGS.length,
    );
    expect(storage.data.has(FLAGS_SESSION_KEY)).toBe(false);
  });

  describe("production URL lock: a default-off locked flag can't be turned on by ?flags=", () => {
    const PROD = true;
    const DEV = false;
    // the lock only bites while the flag is default-off, so model that state
    const OFF = ["personalStats"] as const;
    const defaults = FEATURE_FLAGS.filter((f) => f !== "personalStats");
    const lockedResolve = (
      search: string,
      storage: MemoryStorage,
      build: string | undefined,
      prod?: boolean,
    ): ReturnType<typeof resolveFlags> =>
      resolveFlags(search, storage, build, prod, OFF, URL_LOCKED_IN_PROD_FLAGS);

    it("locks personalStats only", () => {
      expect(URL_LOCKED_IN_PROD_FLAGS).toEqual(["personalStats"]);
    });

    it("dev: ?flags=personalStats turns it on (e2e)", () => {
      expect([
        ...lockedResolve(
          "?flags=personalStats",
          memoryStorage(),
          undefined,
          DEV,
        ),
      ]).toEqual(["personalStats"]);
    });

    it("prod: ?flags=personalStats alone is ignored -> default set", () => {
      const storage = memoryStorage();
      const flags = lockedResolve(
        "?flags=personalStats",
        storage,
        undefined,
        PROD,
      );
      expect([...flags]).toEqual(defaults);
      expect(flags.has("personalStats")).toBe(false);
    });

    it("prod: ?flags=personalStats alone falls back to VITE_FLAGS", () => {
      expect([
        ...lockedResolve(
          "?flags=personalStats",
          memoryStorage(),
          "ghostRace",
          PROD,
        ),
      ]).toEqual(["ghostRace"]);
      // VITE_FLAGS with personalStats still enables it
      expect(
        lockedResolve(
          "?flags=personalStats",
          memoryStorage(),
          "personalStats,report",
          PROD,
        ),
      ).toEqual(new Set(["personalStats", "report"]));
    });

    it("prod: mixed list keeps the other flags, drops personalStats", () => {
      const flags = lockedResolve(
        "?flags=personalStats,ghostRace",
        memoryStorage(),
        undefined,
        PROD,
      );
      expect([...flags]).toEqual(["ghostRace"]);
      // dev keeps both
      expect(
        lockedResolve(
          "?flags=personalStats,ghostRace",
          memoryStorage(),
          undefined,
          DEV,
        ),
      ).toEqual(new Set(["personalStats", "ghostRace"]));
    });

    it("prod: VITE_FLAGS turns it on", () => {
      expect(
        lockedResolve("", memoryStorage(), "personalStats", PROD).has(
          "personalStats",
        ),
      ).toBe(true);
    });

    it("prod: a session-persisted personalStats is ignored", () => {
      const storage = memoryStorage({
        [FLAGS_SESSION_KEY]: "personalStats,quickChat",
      });
      expect([...lockedResolve("", storage, undefined, PROD)]).toEqual([
        "quickChat",
      ]);
      expect(
        lockedResolve(
          "",
          memoryStorage({ [FLAGS_SESSION_KEY]: "personalStats" }),
          undefined,
          PROD,
        ),
      ).toEqual(new Set(defaults));
      // dev honours it
      expect(
        lockedResolve("", storage, undefined, DEV).has("personalStats"),
      ).toBe(true);
    });

    it("prod: other flags behave as before", () => {
      const cases: [string, string | undefined][] = [
        ["", undefined],
        ["?flags=none", undefined],
        ["?flags=ghostRace,report", undefined],
        ["?flags=default", "opponentDogs"],
        ["", "none"],
        ["", "characterSelect,quickMatch"],
      ];
      for (const [search, build] of cases) {
        expect(lockedResolve(search, memoryStorage(), build, PROD)).toEqual(
          lockedResolve(search, memoryStorage(), build, DEV),
        );
      }
      // ?flags=none still beats VITE_FLAGS, personalStats included
      expect(
        lockedResolve("?flags=none", memoryStorage(), "personalStats", PROD)
          .size,
      ).toBe(0);
    });

    it("inert once the flag is default-on (nothing to lock)", () => {
      expect(
        resolveFlags(
          "?flags=personalStats,ghostRace",
          memoryStorage(),
          undefined,
          PROD,
          [],
          URL_LOCKED_IN_PROD_FLAGS,
        ),
      ).toEqual(new Set(["personalStats", "ghostRace"]));
    });
  });
});
