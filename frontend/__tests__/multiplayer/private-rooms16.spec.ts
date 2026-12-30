import { describe, expect, expectTypeOf, it, vi } from "vitest";

import type {
  ErrorCode,
  Features,
  RoomState,
} from "../../src/ts/multiplayer/protocol";

const flags = vi.hoisted(() => new Set<string>(["privateRooms16"]));
vi.mock("../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (f: string) => flags.has(f),
}));

const { MAX_PLAYERS, MAX_PRIVATE_PLAYERS, PLAYER_COLORS, roomMaxPlayers } =
  await import("../../src/ts/multiplayer/protocol");
const Store = await import("../../src/ts/multiplayer/store");
const { playerBg, playerText, PLAYER_BG, PLAYER_TEXT } =
  await import("../../src/ts/multiplayer/components/ui");

describe("16-player private rooms: protocol", () => {
  it("limits match the server", () => {
    expect(MAX_PLAYERS).toBe(8);
    expect(MAX_PRIVATE_PLAYERS).toBe(16);
    expect(PLAYER_COLORS).toHaveLength(16);
    expect(PLAYER_COLORS[15]).toBe("opp16");
  });

  it("types carry ROOM_TOO_LARGE_FOR_OPEN, maxPlayers and the feature", () => {
    expectTypeOf<"ROOM_TOO_LARGE_FOR_OPEN">().toExtend<ErrorCode>();
    expectTypeOf<RoomState["maxPlayers"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<Features["privateRooms16"]>().toEqualTypeOf<
      boolean | undefined
    >();
  });

  it("roomMaxPlayers: the room's own max, else 8", () => {
    expect(roomMaxPlayers({ maxPlayers: 16 })).toBe(16);
    expect(roomMaxPlayers({ maxPlayers: 8 })).toBe(8);
    expect(roomMaxPlayers({})).toBe(8);
    expect(roomMaxPlayers({ maxPlayers: 0 })).toBe(8);
    expect(roomMaxPlayers({ maxPlayers: 2.5 })).toBe(8);
  });

  it("every color has a bg and text class; unknown colors fall back", () => {
    for (const c of PLAYER_COLORS) {
      expect(PLAYER_BG[c]).toBe(`bg-${c}`);
      expect(PLAYER_TEXT[c]).toBe(`text-${c}`);
      expect(playerBg(c)).toBe(`bg-${c}`);
      expect(playerText(c)).toBe(`text-${c}`);
    }
    expect(playerBg("opp99")).toBe("bg-sub");
    expect(playerText("opp99")).toBe("text-sub");
    expect(playerBg(undefined)).toBe("bg-sub");
    expect(playerText("toString")).toBe("text-sub");
  });
});

describe("privateRooms16On", () => {
  it("needs both the client flag and the server feature", () => {
    Store.setServerFeatures({ privateRooms16: true } as Features);
    expect(Store.privateRooms16On()).toBe(true);
    Store.setServerFeatures({ privateRooms16: false } as Features);
    expect(Store.privateRooms16On()).toBe(false);
    Store.setServerFeatures({} as Features);
    expect(Store.privateRooms16On()).toBe(false);
    Store.setServerFeatures({ privateRooms16: true } as Features);
    flags.delete("privateRooms16");
    expect(Store.privateRooms16On()).toBe(false);
  });
});
