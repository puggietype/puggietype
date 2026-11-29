import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({ flag: true }));
vi.mock("../../../../../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) => flag === "resultCards" && fake.flag,
}));

// the Firebase profile carries a real name: it must never reach a card
vi.mock("../../../../../../src/ts/firebase", () => {
  const currentUser = { uid: "fb-uid", displayName: "Jane Real" };
  return {
    app: undefined,
    Auth: { currentUser },
    getAuthenticatedUser: () => currentUser,
    isAuthAvailable: () => true,
  };
});

import type { AccountUser } from "../../../../../../src/ts/accounts/api";
import type { CompletedResult } from "../../../../../../src/ts/states/test";

import { setAccountUser } from "../../../../../../src/ts/accounts/state";
import {
  cardHandle,
  currentCardPayload,
} from "../../../../../../src/ts/components/pages/test/result/result-card/export";
import {
  clearShowHandle,
  loadShowHandle,
  saveShowHandle,
  SHOW_HANDLE_KEY,
} from "../../../../../../src/ts/components/pages/test/result/result-card/handle-pref";
import {
  resultCardAlt,
  resultCardCaption,
  type ResultCardPayload,
} from "../../../../../../src/ts/components/pages/test/result/result-card/payload";
import { renderResultCardCanvas } from "../../../../../../src/ts/components/pages/test/result/result-card/render";
import { resolveCardTheme } from "../../../../../../src/ts/components/pages/test/result/result-card/theme";
import { getAuthenticatedUser } from "../../../../../../src/ts/firebase";
import { KIDS_FLOW_KEY } from "../../../../../../src/ts/multiplayer/leaderboards";
import { setGlarsesMode } from "../../../../../../src/ts/states/glarses-mode";
import {
  setIsTestInvalid,
  setLastResult,
} from "../../../../../../src/ts/states/test";

const accountUser: AccountUser = {
  uid: "acct-uid",
  displayName: "Brave Puggle 4821",
  emailVerified: true,
  ageOk: true,
  lbListed: false,
  verifiedTypist: false,
  status: "active",
  createdAt: "2026-11-01T00:00:00Z",
};

const result = {
  wpm: 72,
  rawWpm: 80,
  acc: 97,
  mode: "time",
  mode2: "30",
  punctuation: false,
  numbers: false,
  language: "english",
  timestamp: new Date(2026, 10, 28, 12).getTime(),
  name: "Jane Real",
} as unknown as CompletedResult;

/** every string the card would draw */
function drawnText(
  payload: NonNullable<ReturnType<typeof currentCardPayload>>,
): string[] {
  const texts: string[] = [];
  const ctx = {
    fillStyle: "",
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    measureText: () => ({ width: 10 }),
    fillText: (t: string) => void texts.push(t),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;
  renderResultCardCanvas(
    payload,
    resolveCardTheme({
      bg: "#161514",
      text: "#ece6dd",
      main: "#e8a96b",
      sub: "#948c84",
    }),
    { canvas },
  );
  return texts;
}

function payloadOf(showHandle: boolean): ResultCardPayload {
  const p = currentCardPayload(showHandle);
  if (p === null) throw new Error("no payload");
  return p;
}

function everything(): string {
  const on = currentCardPayload(true);
  const off = currentCardPayload(false);
  if (on === null || off === null) throw new Error("no payload");
  return [
    JSON.stringify(on),
    JSON.stringify(off),
    resultCardCaption(on),
    resultCardCaption(off),
    resultCardAlt(on),
    resultCardAlt(off),
    ...drawnText(on),
    ...drawnText(off),
  ].join("\n");
}

describe("result card handle", () => {
  beforeEach(() => {
    fake.flag = true;
    localStorage.removeItem(SHOW_HANDLE_KEY);
    setLastResult(result);
    expect(getAuthenticatedUser()?.displayName).toBe("Jane Real");
  });
  afterEach(() => {
    setAccountUser(null);
    setLastResult(null);
    setIsTestInvalid(false);
    setGlarsesMode(false);
    sessionStorage.removeItem(KIDS_FLOW_KEY);
    localStorage.removeItem(SHOW_HANDLE_KEY);
  });

  it("opted in: only the accounts API displayName, never the Firebase name", () => {
    setAccountUser(accountUser);
    const p = payloadOf(true);
    expect(p.handle).toBe("Brave Puggle 4821");
    expect(resultCardCaption(p)).toBe(
      "72 WPM • 97% acc • time 30 • Brave Puggle 4821 on puggietype.com",
    );
    expect(resultCardAlt(p)).toContain("Brave Puggle 4821");
    expect(drawnText(p)).toContain("Brave Puggle 4821");
    expect(everything()).not.toContain("Jane Real");
  });

  it("opted out: no handle anywhere", () => {
    setAccountUser(accountUser);
    const p = payloadOf(false);
    expect(p).not.toHaveProperty("handle");
    expect(resultCardCaption(p)).toBe(
      "72 WPM • 97% acc • time 30 on puggietype.com",
    );
    expect(resultCardAlt(p)).not.toContain("Brave Puggle");
    expect(drawnText(p).join(" ")).not.toContain("Brave Puggle");
    expect(everything()).not.toContain("Jane Real");
  });

  it("no accounts API user: no handle even with a Firebase name and opt-in", () => {
    setAccountUser(null);
    expect(cardHandle(true)).toBeUndefined();
    const p = currentCardPayload(true);
    expect(p).not.toHaveProperty("handle");
    expect(everything()).not.toContain("Jane Real");
  });

  it("the stored choice is off by default and only '1' turns it on", () => {
    expect(loadShowHandle()).toBe(false);
    saveShowHandle(true);
    expect(localStorage.getItem(SHOW_HANDLE_KEY)).toBe("1");
    expect(loadShowHandle()).toBe(true);
    saveShowHandle(false);
    expect(localStorage.getItem(SHOW_HANDLE_KEY)).toBeNull();
    expect(loadShowHandle()).toBe(false);
  });

  it("uses the stored choice when none is passed", () => {
    setAccountUser(accountUser);
    expect(currentCardPayload()?.handle).toBeUndefined();
    saveShowHandle(true);
    expect(currentCardPayload()?.handle).toBe("Brave Puggle 4821");
  });

  it("clearShowHandle removes the stored choice", () => {
    saveShowHandle(true);
    clearShowHandle();
    expect(localStorage.getItem(SHOW_HANDLE_KEY)).toBeNull();
    expect(loadShowHandle()).toBe(false);
  });

  it("no card offered: no payload even with a last result", () => {
    setAccountUser(accountUser);
    const unavailable: [string, () => void][] = [
      ["flag off", () => (fake.flag = false)],
      ["invalid", () => setIsTestInvalid(true)],
      ["kids flow", () => sessionStorage.setItem(KIDS_FLOW_KEY, "1")],
      ["Glarses", () => setGlarsesMode(true)],
    ];
    for (const [name, make] of unavailable) {
      fake.flag = true;
      setIsTestInvalid(false);
      setGlarsesMode(false);
      sessionStorage.removeItem(KIDS_FLOW_KEY);
      expect(currentCardPayload(true), "baseline").not.toBeNull();
      make();
      expect(currentCardPayload(true), name).toBeNull();
      expect(currentCardPayload(false), name).toBeNull();
    }
  });

  it("no last result: no payload", () => {
    setLastResult(null);
    expect(currentCardPayload(true)).toBeNull();
  });
});

describe("result card handle opt-in across accounts", () => {
  type Pref =
    typeof import("../../../../../../src/ts/components/pages/test/result/result-card/handle-pref");
  let pref: Pref;
  let data: Map<string, string>;
  let writes: string[];
  // every write this tab makes, recorded
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      writes.push(`${key}=${value}`);
      data.set(key, value);
    },
    removeItem: (key: string) => void data.delete(key),
  };

  // a fresh module: nothing seen yet, as after a page load
  beforeEach(async () => {
    vi.resetModules();
    pref =
      await import("../../../../../../src/ts/components/pages/test/result/result-card/handle-pref");
    data = new Map();
    writes = [];
    pref.saveShowHandle(true, storage);
  });

  const optedIn = (): boolean => pref.loadShowHandle(storage);
  const sync = (uid: string | null, restored: boolean): void =>
    pref.syncShowHandleAccount(uid, restored, storage);

  it("restore of a signed-in account keeps it, same-uid updates too", () => {
    sync("uid-a", true);
    expect(optedIn()).toBe(true);
    sync("uid-a", false);
    expect(optedIn()).toBe(true);
  });

  it("sign-out clears it", () => {
    sync("uid-a", true);
    sync(null, false);
    expect(optedIn()).toBe(false);
  });

  it("switching from account A to B clears it", () => {
    sync("uid-a", true);
    sync("uid-b", false);
    expect(optedIn()).toBe(false);
  });

  it("signing in after a signed-out state clears a leftover opt-in", () => {
    sync(null, true);
    expect(optedIn()).toBe(true);
    sync("uid-b", false);
    expect(optedIn()).toBe(false);
  });

  it("a sign-in that isn't a restore clears it even as the first state seen", () => {
    sync("uid-b", false);
    expect(optedIn()).toBe(false);
  });

  it("never stores the uid", () => {
    sync("uid-a", true);
    pref.saveShowHandle(true, storage);
    sync("uid-b", false);
    pref.saveShowHandle(true, storage);
    expect([...data]).toEqual([[pref.SHOW_HANDLE_KEY, "1"]]);
    sync(null, false);
    expect(writes).toEqual([
      `${pref.SHOW_HANDLE_KEY}=1`,
      `${pref.SHOW_HANDLE_KEY}=1`,
      `${pref.SHOW_HANDLE_KEY}=1`,
    ]);
    expect(data.size).toBe(0);
  });
});
