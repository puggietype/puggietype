import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomState } from "../../../src/ts/multiplayer/protocol";

import { themes } from "../../../src/ts/constants/themes";
import { AA, contrast } from "../../../src/ts/multiplayer/self-highlight";

const clientFlags = vi.hoisted(() => new Set<string>());
vi.mock("../../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) => clientFlags.has(flag),
}));
const Race = vi.hoisted(() => ({
  backToLobby: vi.fn(),
  cancelNicknameEntry: vi.fn(),
  kickPlayer: vi.fn(),
  leaveRoom: vi.fn(),
  rematch: vi.fn(),
  reportPlayer: vi.fn(),
  rerollName: vi.fn(),
  sendQuickChat: vi.fn(() => true),
  setNickname: vi.fn(),
  setQuickChatHidden: vi.fn(),
  setReady: vi.fn(),
  setRoomOpen: vi.fn(),
  startRace: vi.fn(),
  submitNicknameEntry: vi.fn(),
  toggleQuickChatMute: vi.fn(),
  updateSettings: vi.fn(),
}));
vi.mock("../../../src/ts/multiplayer/race", () => Race);
vi.mock(
  "../../../src/ts/components/pages/test/character-frames",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    loadCharacterSvg: vi.fn(async () => ""),
    prefetchCharacters: vi.fn(),
  }),
);

const Store = await import("../../../src/ts/multiplayer/store");
const { Lobby } = await import("../../../src/ts/multiplayer/components/Lobby");
const { NicknamePrompt } =
  await import("../../../src/ts/multiplayer/components/NicknamePrompt");
const { NICKNAME_STORAGE_KEY } =
  await import("../../../src/ts/multiplayer/private-nicknames");

const player = (
  id: string,
  patch: Partial<RoomState["players"][number]> = {},
): RoomState["players"][number] => ({
  id,
  name: `${id}Pug`,
  isBot: false,
  color: "opp1",
  ready: false,
  inLobby: false,
  connected: true,
  character: "puggie",
  progress: { wordIndex: 0, charIndex: 0, testMs: 0, wpm: 0 },
  finished: false,
  ...patch,
});

const room = (
  players: RoomState["players"],
  extra: Partial<RoomState> = {},
): RoomState => ({
  code: "ABCD2345",
  hostId: "host",
  phase: "lobby",
  settings: {
    mode: "time",
    mode2: 30,
    punctuation: false,
    numbers: false,
    language: "english",
  },
  settingsVersion: 1,
  open: false,
  quickMatch: false,
  players,
  ...extra,
});

const show = (r: RoomState, me = "me"): ReturnType<typeof render> => {
  Store.setMyId(me);
  Store.setRoom(r);
  return render(() => <Lobby room={r} />);
};

beforeEach(() => {
  clientFlags.clear();
  clientFlags.add("privateNicknames");
  clientFlags.add("quickChat");
  Store.setServerFeatures({
    characterSelect: false,
    openRooms: false,
    quickMatch: false,
    report: false,
    quickChat: true,
    privateNicknames: true,
  });
  Store.setQuickChatHiddenSignal(false);
  Store.setLobbyNicknamePending(false);
  Store.setLobbyNicknameError(undefined);
  Store.setMyGeneratedName("mePug");
  localStorage.clear();
  for (const fn of Object.values(Race)) fn.mockClear();
});
afterEach(() => {
  cleanup();
  Store.setRoom(undefined);
});

describe("lobby nickname editing", () => {
  it("shows the field next to the reroll button in a private room", () => {
    const { getByTestId } = show(room([player("host"), player("me")]));
    expect(getByTestId("mp-nickname-edit")).toBeVisible();
    expect(getByTestId("mp-nickname-field")).toHaveAttribute("maxlength", "16");
  });

  it("Enter in the field saves the typed name", () => {
    const { getByTestId } = show(room([player("host"), player("me")]));
    const field = getByTestId("mp-nickname-field");
    fireEvent.input(field, { target: { value: "Speedy" } });
    fireEvent.submit(field.closest("form") as HTMLFormElement);
    expect(Race.setNickname).toHaveBeenCalledWith("Speedy");
  });

  it("prefills from this browser's saved nickname", () => {
    localStorage.setItem(NICKNAME_STORAGE_KEY, "Remembered");
    const { getByTestId } = show(room([player("host"), player("me")]));
    expect(getByTestId("mp-nickname-field")).toHaveValue("Remembered");
  });

  it("a custom name shows 'use pug name', which clears it", () => {
    const { getByTestId } = show(
      room([
        player("host"),
        player("me", {
          name: "Speedy",
          isCustomName: true,
          generatedName: "mePug",
        }),
      ]),
    );
    expect(getByTestId("mp-nickname-field")).toHaveValue("Speedy");
    fireEvent.click(getByTestId("mp-nickname-clear"));
    expect(Race.setNickname).toHaveBeenCalledWith("");
  });

  it("no clear button while on the pug name", () => {
    const { queryByTestId } = show(room([player("host"), player("me")]));
    expect(queryByTestId("mp-nickname-clear")).toBeNull();
  });

  it("shows the server error inline", () => {
    Store.setLobbyNicknameError("That nickname is taken in this room.");
    const { getByTestId } = show(room([player("host"), player("me")]));
    expect(getByTestId("mp-nickname-edit-error")).toHaveTextContent(
      "That nickname is taken in this room.",
    );
    expect(getByTestId("mp-nickname-field")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("disables save while a change is pending", () => {
    Store.setLobbyNicknamePending(true);
    const { getByTestId } = show(room([player("host"), player("me")]));
    expect(getByTestId("mp-nickname-save")).toBeDisabled();
  });

  it.each([
    ["listed in Open Rooms", { open: true }],
    ["Quick Match", { quickMatch: true }],
  ])("is hidden when %s", (_label, extra) => {
    const { queryByTestId } = show(room([player("host"), player("me")], extra));
    expect(queryByTestId("mp-nickname-edit")).toBeNull();
  });

  it("is hidden with a bot in the room", () => {
    const { queryByTestId } = show(
      room([player("host"), player("me"), player("bot", { isBot: true })]),
    );
    expect(queryByTestId("mp-nickname-edit")).toBeNull();
  });

  it("is hidden with the client flag or the server feature off", () => {
    clientFlags.delete("privateNicknames");
    const first = show(room([player("host"), player("me")]));
    expect(first.queryByTestId("mp-nickname-edit")).toBeNull();
    first.unmount();
    clientFlags.add("privateNicknames");
    Store.setServerFeatures({
      characterSelect: false,
      openRooms: false,
      quickMatch: false,
      report: false,
      quickChat: true,
    });
    const { queryByTestId } = show(room([player("host"), player("me")]));
    expect(queryByTestId("mp-nickname-edit")).toBeNull();
  });

  it("lists the custom name in the player list", () => {
    const { container } = show(
      room([
        player("host"),
        player("me", { name: "Speedy", isCustomName: true }),
      ]),
    );
    const row = container.querySelector(
      "[data-testid='mp-player'][data-player-id='me']",
    );
    expect(row).toHaveTextContent("Speedy");
  });
});

describe("ready button placement", () => {
  const following = (a: Element, b: Element): boolean =>
    (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  it("sits right under the player list, above quick chat", () => {
    const { getByTestId, getAllByTestId } = show(
      room([player("host"), player("me")]),
    );
    const wrap = getByTestId("mp-ready-wrap");
    const rows = getAllByTestId("mp-player");
    const list = rows[rows.length - 1]?.closest("ul") as HTMLElement;
    expect(following(list, wrap)).toBe(true);
    expect(following(wrap, getByTestId("mp-quickchat"))).toBe(true);
    expect(list.nextElementSibling).toBe(wrap);
  });

  it("is pinned to the bottom on phones until pressed", () => {
    const { getByTestId, container } = show(
      room([player("host"), player("me")]),
    );
    const wrap = getByTestId("mp-ready-wrap");
    expect(wrap).toHaveAttribute("data-pinned", "true");
    expect(wrap).toHaveClass("max-sm:fixed", "max-sm:bottom-0");
    expect(wrap.className).toContain("env(safe-area-inset-bottom)");
    // compact bar, still a 48px tap target
    expect(getByTestId("mp-ready")).toHaveClass("max-sm:h-12");
    const root = container.querySelector("[data-ready-pinned]");
    expect(root).toHaveAttribute("data-ready-pinned", "true");
  });

  it("flags <html> while pinned, for the page padding and floating buttons", () => {
    const html = document.documentElement;
    const [r, setR] = createSignal(room([player("host"), player("me")]));
    Store.setMyId("me");
    const { unmount } = render(() => <Lobby room={r()} />);
    expect(html).toHaveAttribute("data-ready-pinned");
    setR(room([player("host"), player("me", { ready: true })]));
    expect(html).not.toHaveAttribute("data-ready-pinned");
    setR(room([player("host"), player("me")]));
    expect(html).toHaveAttribute("data-ready-pinned");
    unmount();
    expect(html).not.toHaveAttribute("data-ready-pinned");
  });

  it("unpins once ready", () => {
    const { getByTestId, container } = show(
      room([player("host"), player("me", { ready: true })]),
    );
    expect(getByTestId("mp-ready-wrap")).toHaveAttribute(
      "data-pinned",
      "false",
    );
    expect(getByTestId("mp-ready-wrap")).not.toHaveClass("max-sm:fixed");
    expect(getByTestId("mp-ready")).not.toHaveClass("max-sm:h-12");
    expect(document.documentElement).not.toHaveAttribute("data-ready-pinned");
    expect(container.querySelector("[data-ready-pinned]")).toHaveAttribute(
      "data-ready-pinned",
      "false",
    );
  });

  it("the host has no ready button", () => {
    const { queryByTestId } = show(
      room([player("host"), player("me")]),
      "host",
    );
    expect(queryByTestId("mp-ready-wrap")).toBeNull();
    expect(document.documentElement).not.toHaveAttribute("data-ready-pinned");
  });

  it("quick chat starts collapsed in the lobby", () => {
    const { getByTestId } = show(room([player("host"), player("me")]));
    expect(getByTestId("mp-quickchat-toggle")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });
});

describe("NicknamePrompt", () => {
  const prompt = (
    flow: Parameters<typeof NicknamePrompt>[0]["flow"],
  ): ReturnType<typeof render> => render(() => <NicknamePrompt flow={flow} />);

  it("shows a connecting state until welcome", () => {
    const { getByTestId, queryByTestId } = prompt({
      entry: { kind: "create" },
      stage: "connecting",
    });
    expect(getByTestId("mp-nickname-connecting")).toBeVisible();
    expect(queryByTestId("mp-nickname-input")).toBeNull();
  });

  it("suggests the pug name and prefills the saved nickname", () => {
    localStorage.setItem(NICKNAME_STORAGE_KEY, "Remembered");
    const { getByTestId } = prompt({
      entry: { kind: "create" },
      stage: "prompt",
    });
    const input = getByTestId("mp-nickname-input");
    expect(input).toHaveValue("Remembered");
    expect(input).toHaveAttribute("placeholder", "mePug");
    expect(input).toHaveAttribute("maxlength", "16");
    expect(getByTestId("mp-nickname-guest")).toHaveTextContent("play as mePug");
    expect(getByTestId("mp-nickname-submit")).toHaveTextContent("create room");
  });

  it("join keeps the room code visible", () => {
    const { getByTestId } = prompt({
      entry: { kind: "join", code: "ABCD2345" },
      stage: "prompt",
    });
    expect(getByTestId("mp-nickname-prompt")).toHaveAttribute(
      "data-entry",
      "join",
    );
    expect(getByTestId("mp-nickname-code")).toHaveTextContent("ABCD2345");
    expect(getByTestId("mp-nickname-submit")).toHaveTextContent("join room");
  });

  it("submits the typed nickname", () => {
    const { getByTestId } = prompt({
      entry: { kind: "create" },
      stage: "prompt",
    });
    const input = getByTestId("mp-nickname-input");
    fireEvent.input(input, { target: { value: "Speedy" } });
    fireEvent.click(getByTestId("mp-nickname-submit"));
    expect(Race.submitNicknameEntry).toHaveBeenCalledWith("Speedy");
  });

  it("one character is too short: inline hint, aria-invalid true, submit disabled (F2)", () => {
    const { getByTestId } = prompt({
      entry: { kind: "create" },
      stage: "prompt",
    });
    const input = getByTestId("mp-nickname-input");
    expect(input).toHaveAttribute("aria-invalid", "false");
    fireEvent.input(input, { target: { value: "x" } });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(getByTestId("mp-nickname-submit")).toBeDisabled();
    expect(getByTestId("mp-nickname-error")).toHaveTextContent(
      "use at least 2 characters",
    );
    // valid 2-char input clears aria-invalid
    fireEvent.input(input, { target: { value: "xy" } });
    expect(input).toHaveAttribute("aria-invalid", "false");
    // blank input also clears aria-invalid
    fireEvent.input(input, { target: { value: "" } });
    expect(input).toHaveAttribute("aria-invalid", "false");
  });

  it("play as the pug name submits blank", () => {
    localStorage.setItem(NICKNAME_STORAGE_KEY, "Remembered");
    const { getByTestId } = prompt({
      entry: { kind: "create" },
      stage: "prompt",
    });
    fireEvent.click(getByTestId("mp-nickname-guest"));
    expect(Race.submitNicknameEntry).toHaveBeenCalledWith("");
  });

  it("shows a server error inline and keeps the code", () => {
    const { getByTestId } = prompt({
      entry: { kind: "join", code: "ABCD2345" },
      stage: "prompt",
      error: "That nickname is taken in this room.",
    });
    expect(getByTestId("mp-nickname-error")).toHaveTextContent(
      "That nickname is taken in this room.",
    );
    expect(getByTestId("mp-nickname-code")).toHaveTextContent("ABCD2345");
  });

  it("error text sits on a bg-bg pill (text-error >= 4.5:1 in puggie themes)", () => {
    const { getByTestId } = prompt({
      entry: { kind: "create" },
      stage: "prompt",
      error: "That nickname is taken in this room.",
    });
    const err = getByTestId("mp-nickname-error");
    expect(err).toHaveClass("text-error");
    expect(err.querySelector("span")).toHaveClass("bg-bg");
    for (const t of [themes.puggie_dark, themes.puggie_light]) {
      expect(contrast(t.error, t.bg)).toBeGreaterThanOrEqual(AA);
    }
  });

  it("no empty pill when there is no error", () => {
    const { getByTestId } = prompt({
      entry: { kind: "create" },
      stage: "prompt",
    });
    expect(getByTestId("mp-nickname-error").querySelector("span")).toBeNull();
  });

  it("back cancels", () => {
    const { getByTestId } = prompt({
      entry: { kind: "create" },
      stage: "prompt",
    });
    fireEvent.click(getByTestId("mp-nickname-cancel"));
    expect(Race.cancelNicknameEntry).toHaveBeenCalled();
  });

  it("disables the buttons while sending", () => {
    const { getByTestId } = prompt({
      entry: { kind: "create" },
      stage: "sending",
    });
    expect(getByTestId("mp-nickname-submit")).toBeDisabled();
    expect(getByTestId("mp-nickname-guest")).toBeDisabled();
  });
});
