import { describe, expect, expectTypeOf, it } from "vitest";

import {
  cleanNickname,
  ENTRY_NICKNAME_ERRORS,
  LOBBY_NICKNAME_ERRORS,
  loadSavedNickname,
  NICKNAME_STORAGE_KEY,
  nicknameLengthOk,
  nicknameRoomEligible,
  sameNickname,
  saveNickname,
} from "../../src/ts/multiplayer/private-nicknames";
import {
  ClientMessageSchema,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  NICKNAME_WIRE_MAX_LENGTH,
  type ErrorCode,
  type Features,
  type PlayerState,
} from "../../src/ts/multiplayer/protocol";

const memory = (): Storage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    length: 0,
    clear: () => data.clear(),
    key: () => null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};

describe("protocol", () => {
  it("limits match the server", () => {
    expect(NICKNAME_MIN_LENGTH).toBe(2);
    expect(NICKNAME_MAX_LENGTH).toBe(16);
    expect(NICKNAME_WIRE_MAX_LENGTH).toBe(64);
  });

  it("create / join take an optional nickname; player:nickname is strict", () => {
    const ok = (m: unknown): boolean =>
      ClientMessageSchema.safeParse(m).success;
    expect(ok({ type: "room:create" })).toBe(true);
    expect(ok({ type: "room:create", nickname: "Speedy" })).toBe(true);
    expect(ok({ type: "room:join", code: "ABCD2345" })).toBe(true);
    expect(ok({ type: "room:join", code: "ABCD2345", nickname: "Sp" })).toBe(
      true,
    );
    expect(ok({ type: "player:nickname", nickname: "" })).toBe(true);
    expect(ok({ type: "player:nickname" })).toBe(false);
    expect(ok({ type: "player:nickname", nickname: "x".repeat(65) })).toBe(
      false,
    );
  });

  it("types carry the nickname fields", () => {
    expectTypeOf<Features["privateNicknames"]>().toEqualTypeOf<
      boolean | undefined
    >();
    expectTypeOf<PlayerState["isCustomName"]>().toEqualTypeOf<
      true | undefined
    >();
    expectTypeOf<PlayerState["generatedName"]>().toEqualTypeOf<
      string | undefined
    >();
    expectTypeOf<"NICKNAME_TAKEN">().toExtend<ErrorCode>();
    expectTypeOf<"INVALID_NICKNAME">().toExtend<ErrorCode>();
    expectTypeOf<"NICKNAME_UNAVAILABLE">().toExtend<ErrorCode>();
  });
});

describe("private-nicknames helpers", () => {
  it("only private, unlisted, bot-free, non-Quick-Match rooms", () => {
    const human = { isBot: false } as PlayerState;
    const bot = { isBot: true } as PlayerState;
    const base = { open: false, quickMatch: false, players: [human] };
    expect(nicknameRoomEligible(base)).toBe(true);
    expect(nicknameRoomEligible({ ...base, open: true })).toBe(false);
    expect(nicknameRoomEligible({ ...base, quickMatch: true })).toBe(false);
    expect(nicknameRoomEligible({ ...base, players: [human, bot] })).toBe(
      false,
    );
  });

  it("cleanNickname trims and caps at 16 code points", () => {
    expect(cleanNickname("  Speedy ")).toBe("Speedy");
    expect(cleanNickname("a".repeat(20))).toBe("a".repeat(16));
    expect([...cleanNickname("🐶".repeat(20))]).toHaveLength(16);
    expect(cleanNickname("   ")).toBe("");
  });

  it("length: blank or at least 2", () => {
    expect(nicknameLengthOk("")).toBe(true);
    expect(nicknameLengthOk("a")).toBe(false);
    expect(nicknameLengthOk("ab")).toBe(true);
    expect(nicknameLengthOk("🐶")).toBe(false);
  });

  it("sameNickname compares the trimmed NFC form", () => {
    expect(sameNickname(" Zoë", "Zoë ")).toBe(true);
    expect(sameNickname("Zoe", "Zoë")).toBe(false);
  });

  it("saves, loads and forgets one localStorage key", () => {
    const s = memory();
    expect(loadSavedNickname(s)).toBe("");
    saveNickname(s, " Speedy ");
    expect(s.data.get(NICKNAME_STORAGE_KEY)).toBe("Speedy");
    expect(loadSavedNickname(s)).toBe("Speedy");
    saveNickname(s, "");
    expect(s.data.has(NICKNAME_STORAGE_KEY)).toBe(false);
    expect([...s.data.keys()]).toEqual([]);
  });

  it("storage that throws or is missing is harmless", () => {
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("full");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    expect(loadSavedNickname(broken)).toBe("");
    expect(() => saveNickname(broken, "Speedy")).not.toThrow();
    expect(loadSavedNickname(undefined)).toBe("");
  });

  it("inline error sets", () => {
    expect([...ENTRY_NICKNAME_ERRORS].sort()).toEqual([
      "INVALID_NICKNAME",
      "NICKNAME_TAKEN",
      "NICKNAME_UNAVAILABLE",
      "RATE_LIMITED",
    ]);
    for (const c of ENTRY_NICKNAME_ERRORS) {
      expect(LOBBY_NICKNAME_ERRORS.has(c)).toBe(true);
    }
  });
});
