import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  signInEmail: vi.fn(),
  signInGoogle: vi.fn(),
  createUserEmail: vi.fn(),
  deleteFirebaseUser: vi.fn(),
  sendVerification: vi.fn(),
  sendPasswordReset: vi.fn(),
  getFreshUser: vi.fn(),
  reauthenticate: vi.fn(),
  reauthKind: vi.fn(),
  getUserIdToken: vi.fn(),
  getRestoredUser: vi.fn(),
  signOutFirebase: vi.fn(),
  checkPasswordResetCode: vi.fn(),
  resetPassword: vi.fn(),
  applyEmailActionCode: vi.fn(),
  checkRecoverEmailCode: vi.fn(),
}));
vi.mock("../../src/ts/accounts/firebase-sdk", () => sdk);

const api = vi.hoisted(() => ({
  createSession: vi.fn(),
  getMe: vi.fn(),
  deleteMe: vi.fn(),
}));
vi.mock("../../src/ts/accounts/api", () => api);

const settingsSync = vi.hoisted(() => ({ onAccountChange: vi.fn() }));
vi.mock("../../src/ts/accounts/settings-sync", () => settingsSync);

vi.mock("../../src/ts/accounts/config", async (importOriginal) => {
  const real =
    await importOriginal<typeof import("../../src/ts/accounts/config")>();
  return {
    ...real,
    getAccountsConfig: () =>
      real.parseAccountsConfig({
        VITE_ACCOUNTS_API_URL: "https://api.example.test",
        VITE_FIREBASE_API_KEY: "k",
        VITE_FIREBASE_AUTH_DOMAIN: "x.firebaseapp.com",
        VITE_FIREBASE_PROJECT_ID: "x",
        VITE_FIREBASE_APP_ID: "a",
      }),
  };
});

import {
  SESSION_HINT_KEY,
  SETTINGS_DIRTY_KEY,
} from "../../src/ts/accounts/flag";
import { WEAK_PASSWORD } from "../../src/ts/accounts/password";
import {
  AGE_BLOCK_KEY,
  blockAge,
  isAgeBlocked,
} from "../../src/ts/accounts/age";
import {
  AGE_BLOCKED,
  applyRecoverEmailLink,
  applyVerifyEmailLink,
  checkResetLink,
  finishPasswordReset,
  LINK_INVALID,
  cancelAgeCheck,
  completeAgeCheck,
  deleteAccount,
  firebaseErrorMessage,
  getReauthKind,
  refreshVerification,
  requestPasswordReset,
  resendVerification,
  restoreSession,
  signIn,
  signOut,
  signUp,
} from "../../src/ts/accounts/session";
import { callWithIdToken } from "../../src/ts/accounts/authed-call";
import { getAccountUser, setAccountUser } from "../../src/ts/accounts/state";
import { accountsCopy } from "../../src/ts/accounts/strings";

const fbUser = { uid: "u1", emailVerified: true };
const user = {
  uid: "u1",
  displayName: "Sleepy Pug 42",
  emailVerified: true,
  ageOk: true,
  lbListed: false,
  verifiedTypist: false,
  status: "active",
  createdAt: "2026-11-04T00:00:00.000Z",
};

beforeEach(() => {
  sdk.signInEmail.mockResolvedValue(fbUser);
  sdk.signInGoogle.mockResolvedValue({ user: fbUser, isNew: false });
  sdk.createUserEmail.mockResolvedValue(fbUser);
  sdk.deleteFirebaseUser.mockResolvedValue(undefined);
  sdk.sendVerification.mockResolvedValue(undefined);
  sdk.sendPasswordReset.mockResolvedValue(undefined);
  sdk.reauthenticate.mockResolvedValue(undefined);
  sdk.getUserIdToken.mockResolvedValue("id-token");
  sdk.signOutFirebase.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  setAccountUser(null);
  vi.unstubAllGlobals();
});

/** lets the gated import("./settings-sync") resolve */
async function settle(): Promise<void> {
  await new Promise((r) => setTimeout(r, 0));
}

describe("accounts settings sync hook", () => {
  beforeEach(() => {
    sdk.getRestoredUser.mockResolvedValue(fbUser);
    api.getMe.mockResolvedValue({ ok: true, user });
  });

  it("flag on: starts after restore, stops on sign-out", async () => {
    vi.stubGlobal("__FEATURE_ACCOUNTS__", true);
    await restoreSession();
    await settle();
    expect(settingsSync.onAccountChange).toHaveBeenCalledWith("u1");
    localStorage.setItem(SETTINGS_DIRTY_KEY, "u1");
    await signOut();
    await settle();
    expect(settingsSync.onAccountChange).toHaveBeenLastCalledWith(null);
    expect(localStorage.getItem(SETTINGS_DIRTY_KEY)).toBeNull();
  });

  it("flag on: a signed-out boot never starts it", async () => {
    vi.stubGlobal("__FEATURE_ACCOUNTS__", true);
    sdk.getRestoredUser.mockResolvedValue(null);
    await restoreSession();
    await settle();
    expect(settingsSync.onAccountChange).not.toHaveBeenCalled();
  });

  it("flag off: never reached", async () => {
    await restoreSession();
    await signOut();
    await settle();
    expect(settingsSync.onAccountChange).not.toHaveBeenCalled();
  });
});

describe("accounts result card handle opt-in", () => {
  type Session = typeof import("../../src/ts/accounts/session");
  type Pref =
    typeof import("../../src/ts/components/pages/test/result/result-card/handle-pref");
  let session: Session;
  let pref: Pref;
  const userA = { ...user, uid: "acct-a-7f3c" };
  const userB = { ...user, uid: "acct-b-91d2", displayName: "Grumpy Pug 7" };

  // fresh modules: a new page load that has seen no account yet
  beforeEach(async () => {
    vi.resetModules();
    session = await import("../../src/ts/accounts/session");
    pref =
      await import("../../src/ts/components/pages/test/result/result-card/handle-pref");
    sdk.getRestoredUser.mockResolvedValue(fbUser);
    api.getMe.mockResolvedValue({ ok: true, user: userA });
    pref.saveShowHandle(true);
  });

  it("restore of the same signed-in account keeps it", async () => {
    await session.restoreSession();
    expect(pref.loadShowHandle()).toBe(true);
    sdk.getFreshUser.mockResolvedValue(fbUser);
    expect(await session.refreshVerification()).toBe(true);
    expect(pref.loadShowHandle()).toBe(true);
  });

  it("sign-out clears it", async () => {
    await session.restoreSession();
    await session.signOut();
    expect(pref.loadShowHandle()).toBe(false);
    expect(localStorage.getItem(pref.SHOW_HANDLE_KEY)).toBeNull();
  });

  it("switching to another account clears it", async () => {
    await session.restoreSession();
    api.createSession.mockResolvedValue({ ok: true, user: userB });
    await session.signIn({ kind: "google" }, "t");
    expect(pref.loadShowHandle()).toBe(false);
  });

  it("signing in after a signed-out boot clears a leftover opt-in", async () => {
    sdk.getRestoredUser.mockResolvedValue(null);
    await session.restoreSession();
    expect(pref.loadShowHandle()).toBe(true);
    api.createSession.mockResolvedValue({ ok: true, user: userB });
    await session.signIn({ kind: "google" }, "t");
    expect(pref.loadShowHandle()).toBe(false);
  });

  it("never stores the uid", async () => {
    await session.restoreSession();
    pref.saveShowHandle(true);
    api.createSession.mockResolvedValue({ ok: true, user: userB });
    await session.signIn({ kind: "google" }, "t");
    pref.saveShowHandle(true);
    const stored = JSON.stringify({ ...localStorage, ...sessionStorage });
    expect(stored).not.toContain(userA.uid);
    expect(stored).not.toContain(userB.uid);
  });
});

describe("accounts callWithIdToken", () => {
  const ok = { ok: true as const };
  const unauthorized = {
    ok: false as const,
    status: 401,
    code: "unauthorized",
    message: "x",
  };

  it("passes the API url and the user's ID token", async () => {
    sdk.getRestoredUser.mockResolvedValue(fbUser);
    const run = vi.fn(async () => ok);
    expect(await callWithIdToken(run)).toBe(ok);
    expect(run).toHaveBeenCalledWith({
      apiUrl: "https://api.example.test",
      idToken: "id-token",
    });
  });

  it("a 401 refreshes the token once, never more", async () => {
    sdk.getRestoredUser.mockResolvedValue(fbUser);
    sdk.getUserIdToken.mockImplementation(async (_u, refresh?: boolean) =>
      refresh === true ? "fresh-token" : "id-token",
    );
    const run = vi.fn(async () => unauthorized);
    const result = await callWithIdToken(run);
    expect(result).toBe(unauthorized);
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1]).toEqual([
      { apiUrl: "https://api.example.test", idToken: "fresh-token" },
    ]);
  });

  it("no Firebase user: refused without a request", async () => {
    sdk.getRestoredUser.mockResolvedValue(null);
    const run = vi.fn(async () => ok);
    const result = await callWithIdToken(run);
    expect(result).toMatchObject({ ok: false, status: 401 });
    expect(run).not.toHaveBeenCalled();
  });

  it("never throws", async () => {
    sdk.getRestoredUser.mockRejectedValue(new Error("boom"));
    expect(await callWithIdToken(vi.fn(async () => ok))).toMatchObject({
      ok: false,
      status: 0,
      message: accountsCopy.api.network,
    });
  });
});

describe("accounts session", () => {
  it("email sign-in sends the id and turnstile tokens to the API", async () => {
    api.createSession.mockResolvedValue({ ok: true, user, created: false });
    const result = await signIn(
      { kind: "email", email: "a@b.test", password: "pw" },
      "ts-token",
    );
    expect(result).toEqual({ status: "signed-in", created: false });
    expect(sdk.signInEmail).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "x" }),
      "a@b.test",
      "pw",
    );
    expect(api.createSession).toHaveBeenCalledWith({
      apiUrl: "https://api.example.test",
      idToken: "id-token",
      turnstileToken: "ts-token",
    });
    expect(getAccountUser()).toEqual(user);
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBe("1");
  });

  it("google sign-in uses the popup", async () => {
    api.createSession.mockResolvedValue({ ok: true, user, created: true });
    expect(await signIn({ kind: "google" }, "t")).toEqual({
      status: "signed-in",
      created: true,
    });
    expect(sdk.signInGoogle).toHaveBeenCalledTimes(1);
  });

  it("API refusal signs out of Firebase and leaves no session", async () => {
    api.createSession.mockResolvedValue({
      ok: false,
      status: 403,
      code: "turnstile_failed",
      message: accountsCopy.api.turnstileFailed,
    });
    const result = await signIn({ kind: "google" }, "t");
    expect(result).toEqual({
      status: "error",
      code: "turnstile_failed",
      message: accountsCopy.api.turnstileFailed,
    });
    expect(sdk.signOutFirebase).toHaveBeenCalledTimes(1);
    expect(getAccountUser()).toBeNull();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it("Firebase errors never reach the API", async () => {
    sdk.signInEmail.mockRejectedValue({ code: "auth/invalid-credential" });
    const result = await signIn(
      { kind: "email", email: "a@b.test", password: "x" },
      "t",
    );
    expect(result).toEqual({
      status: "error",
      code: "",
      message: "Email or password is incorrect",
    });
    expect(api.createSession).not.toHaveBeenCalled();
  });

  it("maps unknown Firebase errors to a generic message", () => {
    expect(firebaseErrorMessage({ code: "auth/weird" })).toBe(
      accountsCopy.firebaseFallback,
    );
    expect(firebaseErrorMessage(new Error("x"))).toBe(
      accountsCopy.firebaseFallback,
    );
  });

  it("restore asks GET /v1/me with the restored user's token", async () => {
    localStorage.setItem(SESSION_HINT_KEY, "1");
    sdk.getRestoredUser.mockResolvedValue({ ...fbUser, extra: 1 });
    api.getMe.mockResolvedValue({ ok: true, user });
    await restoreSession();
    expect(api.getMe).toHaveBeenCalledWith({
      apiUrl: "https://api.example.test",
      idToken: "id-token",
    });
    expect(getAccountUser()).toEqual(user);
  });

  it("restore clears a stale hint when Firebase has no user", async () => {
    localStorage.setItem(SESSION_HINT_KEY, "1");
    sdk.getRestoredUser.mockResolvedValue(null);
    await restoreSession();
    expect(api.getMe).not.toHaveBeenCalled();
    expect(getAccountUser()).toBeNull();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it.each([401, 404])("restore signs out on %i", async (status) => {
    localStorage.setItem(SESSION_HINT_KEY, "1");
    sdk.getRestoredUser.mockResolvedValue(fbUser);
    api.getMe.mockResolvedValue({ ok: false, status, code: "", message: "" });
    await restoreSession();
    expect(sdk.signOutFirebase).toHaveBeenCalledTimes(1);
    expect(getAccountUser()).toBeNull();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it.each([0, 503])("restore keeps the hint on %i", async (status) => {
    localStorage.setItem(SESSION_HINT_KEY, "1");
    sdk.getRestoredUser.mockResolvedValue(fbUser);
    api.getMe.mockResolvedValue({ ok: false, status, code: "", message: "" });
    await restoreSession();
    expect(sdk.signOutFirebase).not.toHaveBeenCalled();
    expect(getAccountUser()).toBeNull();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBe("1");
  });

  it("sign-out clears state even if Firebase throws", async () => {
    setAccountUser(user);
    localStorage.setItem(SESSION_HINT_KEY, "1");
    sdk.signOutFirebase.mockRejectedValue(new Error("offline"));
    await expect(signOut()).rejects.toThrow("offline");
    expect(getAccountUser()).toBeNull();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });
});

const refusal = (
  code: string,
  status = 403,
): { ok: false; status: number; code: string; message: string } => ({
  ok: false,
  status,
  code,
  message: `m:${code}`,
});
const lastSessionCall = (): Record<string, unknown> =>
  api.createSession.mock.calls.at(-1)?.[0] as Record<string, unknown>;

describe("accounts sign-up and age check", () => {
  const email = {
    kind: "email",
    email: "a@b.test",
    password: "longenough",
  } as const;

  it("email sign-up creates the Firebase user and sends ageOk: true", async () => {
    api.createSession.mockResolvedValue({ ok: true, user, created: true });
    expect(await signUp(email, "t")).toEqual({
      status: "signed-in",
      created: true,
    });
    expect(sdk.createUserEmail).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "x" }),
      "a@b.test",
      "longenough",
    );
    expect(sdk.signInEmail).not.toHaveBeenCalled();
    expect(lastSessionCall()).toEqual({
      apiUrl: "https://api.example.test",
      idToken: "id-token",
      turnstileToken: "t",
      ageOk: true,
    });
  });

  it("sign-up refused by the API deletes the just-created Firebase user", async () => {
    api.createSession.mockResolvedValue(refusal("turnstile_failed"));
    const result = await signUp(email, "t");
    expect(result).toMatchObject({ status: "error", code: "turnstile_failed" });
    expect(sdk.deleteFirebaseUser).toHaveBeenCalledWith(fbUser);
    expect(getAccountUser()).toBeNull();
  });

  it("a failed delete still signs out", async () => {
    api.createSession.mockResolvedValue(refusal("turnstile_failed"));
    sdk.deleteFirebaseUser.mockRejectedValue({ code: "x" });
    await signUp(email, "t");
    expect(sdk.signOutFirebase).toHaveBeenCalledTimes(1);
  });

  it("sign-up on a blocked device never reaches Firebase", async () => {
    blockAge(localStorage);
    expect(await signUp({ kind: "google" }, "t")).toMatchObject({
      status: "error",
      code: AGE_BLOCKED,
    });
    expect(sdk.signInGoogle).not.toHaveBeenCalled();
    expect(sdk.createUserEmail).not.toHaveBeenCalled();
  });

  it("first Google sign-in: age_check_required asks, then retries", async () => {
    sdk.signInGoogle.mockResolvedValue({ user: fbUser, isNew: true });
    api.createSession.mockResolvedValueOnce(refusal("age_check_required"));
    expect(await signIn({ kind: "google" }, "t1")).toEqual({
      status: "needs-age",
    });
    expect(lastSessionCall()).not.toHaveProperty("ageOk");
    // Firebase stays signed in while the question is open
    expect(sdk.signOutFirebase).not.toHaveBeenCalled();
    expect(sdk.deleteFirebaseUser).not.toHaveBeenCalled();

    api.createSession.mockResolvedValueOnce({ ok: true, user, created: true });
    expect(await completeAgeCheck(true, "t2")).toEqual({
      status: "signed-in",
      created: true,
    });
    expect(lastSessionCall()).toMatchObject({
      turnstileToken: "t2",
      ageOk: true,
    });
    expect(getAccountUser()).toEqual(user);
  });

  it("under 13 at the age question: Firebase user deleted, device blocked", async () => {
    sdk.signInGoogle.mockResolvedValue({ user: fbUser, isNew: true });
    api.createSession.mockResolvedValueOnce(refusal("age_check_required"));
    await signIn({ kind: "google" }, "t1");

    expect(await completeAgeCheck(false, "t2")).toMatchObject({
      status: "error",
      code: AGE_BLOCKED,
    });
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(sdk.deleteFirebaseUser).toHaveBeenCalledWith(fbUser);
    expect(isAgeBlocked(localStorage)).toBe(true);
    expect(getAccountUser()).toBeNull();
    // nothing left pending
    expect(await completeAgeCheck(true, "t3")).toMatchObject({
      status: "error",
    });
    expect(api.createSession).toHaveBeenCalledTimes(1);
  });

  it("age_check_required on a blocked device is refused at once", async () => {
    blockAge(localStorage);
    api.createSession.mockResolvedValueOnce(refusal("age_check_required"));
    expect(await signIn({ kind: "google" }, "t")).toMatchObject({
      status: "error",
      code: AGE_BLOCKED,
    });
    expect(sdk.deleteFirebaseUser).toHaveBeenCalledWith(fbUser);
  });

  describe("a new tab after an under-13 answer", () => {
    // a new tab or a restart: fresh sessionStorage and module state, same
    // localStorage
    const openNewTab = async (): Promise<
      typeof import("../../src/ts/accounts/session")
    > => {
      sessionStorage.clear();
      vi.resetModules();
      return import("../../src/ts/accounts/session");
    };

    beforeEach(async () => {
      sdk.signInGoogle.mockResolvedValue({ user: fbUser, isNew: true });
      api.createSession.mockResolvedValueOnce(refusal("age_check_required"));
      await signIn({ kind: "google" }, "t1");
      await completeAgeCheck(false, "t2");
      expect(isAgeBlocked(localStorage)).toBe(true);
      vi.clearAllMocks();
    });

    it("signUp is refused before Firebase", async () => {
      const tab = await openNewTab();
      expect(await tab.signUp(email, "t")).toMatchObject({
        status: "error",
        code: AGE_BLOCKED,
      });
      expect(sdk.createUserEmail).not.toHaveBeenCalled();
      expect(sdk.signInGoogle).not.toHaveBeenCalled();
      expect(api.createSession).not.toHaveBeenCalled();
    });

    it("establish refuses age_check_required without asking again", async () => {
      const tab = await openNewTab();
      sdk.signInGoogle.mockResolvedValue({ user: fbUser, isNew: true });
      api.createSession.mockResolvedValueOnce(refusal("age_check_required"));
      expect(await tab.signIn({ kind: "google" }, "t")).toMatchObject({
        status: "error",
        code: AGE_BLOCKED,
      });
      expect(sdk.deleteFirebaseUser).toHaveBeenCalledWith(fbUser);
      expect(api.createSession).toHaveBeenCalledTimes(1);
      expect(await tab.completeAgeCheck(true, "t3")).toMatchObject({
        status: "error",
      });
      expect(api.createSession).toHaveBeenCalledTimes(1);
    });

    it("only the flag is stored, in localStorage", () => {
      expect(Object.keys(localStorage)).toEqual([AGE_BLOCK_KEY]);
      expect(sessionStorage).toHaveLength(0);
    });
  });

  describe("password length", () => {
    const withPassword = (password: string) =>
      ({ kind: "email", email: "a@b.test", password }) as const;
    const weakText = accountsCopy.firebase["auth/weak-password"];

    it("7 characters: refused with the weak-password text, before Firebase", async () => {
      expect(await signUp(withPassword("1234567"), "t")).toEqual({
        status: "error",
        code: WEAK_PASSWORD,
        message: weakText,
      });
      expect(sdk.createUserEmail).not.toHaveBeenCalled();
      expect(api.createSession).not.toHaveBeenCalled();
    });

    it("8 characters go on to Firebase", async () => {
      api.createSession.mockResolvedValue({ ok: true, user, created: true });
      expect(await signUp(withPassword("12345678"), "t")).toMatchObject({
        status: "signed-in",
      });
      expect(sdk.createUserEmail).toHaveBeenCalledWith(
        expect.anything(),
        "a@b.test",
        "12345678",
      );
    });

    it("a blocked device still gets the age text, not the password one", async () => {
      blockAge(localStorage);
      expect(await signUp(withPassword(""), "t")).toMatchObject({
        code: AGE_BLOCKED,
      });
    });

    it("sign-in is not checked (existing passwords keep working)", async () => {
      api.createSession.mockResolvedValue({ ok: true, user, created: false });
      expect(await signIn(withPassword("short"), "t")).toMatchObject({
        status: "signed-in",
      });
      expect(sdk.signInEmail).toHaveBeenCalledTimes(1);
    });
  });

  describe("the block expires after 365 days", () => {
    const DAY = 24 * 60 * 60 * 1000;
    const blockedDaysAgo = (days: number): void =>
      blockAge(localStorage, Date.now() - days * DAY);

    it("signUp: refused at 364 days", async () => {
      blockedDaysAgo(364);
      expect(await signUp(email, "t")).toMatchObject({ code: AGE_BLOCKED });
      expect(sdk.createUserEmail).not.toHaveBeenCalled();
      expect(isAgeBlocked(localStorage)).toBe(true);
    });

    it("signUp: goes ahead at 366 days, flag cleared", async () => {
      blockedDaysAgo(366);
      api.createSession.mockResolvedValue({ ok: true, user, created: true });
      expect(await signUp(email, "t")).toMatchObject({ status: "signed-in" });
      expect(sdk.createUserEmail).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem(AGE_BLOCK_KEY)).toBeNull();
    });

    it("establish: age_check_required refused at 364 days", async () => {
      blockedDaysAgo(364);
      sdk.signInGoogle.mockResolvedValue({ user: fbUser, isNew: true });
      api.createSession.mockResolvedValueOnce(refusal("age_check_required"));
      expect(await signIn({ kind: "google" }, "t")).toMatchObject({
        code: AGE_BLOCKED,
      });
      expect(sdk.deleteFirebaseUser).toHaveBeenCalledWith(fbUser);
    });

    it("establish: asks the age question again at 366 days", async () => {
      blockedDaysAgo(366);
      sdk.signInGoogle.mockResolvedValue({ user: fbUser, isNew: true });
      api.createSession.mockResolvedValueOnce(refusal("age_check_required"));
      expect(await signIn({ kind: "google" }, "t")).toEqual({
        status: "needs-age",
      });
      expect(sdk.deleteFirebaseUser).not.toHaveBeenCalled();
      expect(localStorage.getItem(AGE_BLOCK_KEY)).toBeNull();
      await cancelAgeCheck();
    });

    it.each(["1", "junk", JSON.stringify({ v: "1", t: "soon" })])(
      "a malformed flag (%s) is cleared and blocks neither path",
      async (raw) => {
        localStorage.setItem(AGE_BLOCK_KEY, raw);
        api.createSession.mockResolvedValue({ ok: true, user, created: true });
        expect(await signUp(email, "t")).toMatchObject({
          status: "signed-in",
        });
        expect(localStorage.getItem(AGE_BLOCK_KEY)).toBeNull();

        localStorage.setItem(AGE_BLOCK_KEY, raw);
        sdk.signInGoogle.mockResolvedValue({ user: fbUser, isNew: true });
        api.createSession.mockResolvedValueOnce(refusal("age_check_required"));
        expect(await signIn({ kind: "google" }, "t")).toEqual({
          status: "needs-age",
        });
        expect(localStorage.getItem(AGE_BLOCK_KEY)).toBeNull();
        await cancelAgeCheck();
      },
    );
  });

  it("cancel deletes a just-created user, else only signs out", async () => {
    api.createSession.mockResolvedValue(refusal("age_check_required"));
    sdk.signInGoogle.mockResolvedValue({ user: fbUser, isNew: true });
    await signIn({ kind: "google" }, "t");
    await cancelAgeCheck();
    expect(sdk.deleteFirebaseUser).toHaveBeenCalledTimes(1);

    sdk.signInGoogle.mockResolvedValue({ user: fbUser, isNew: false });
    await signIn({ kind: "google" }, "t");
    await cancelAgeCheck();
    expect(sdk.deleteFirebaseUser).toHaveBeenCalledTimes(1);
    expect(sdk.signOutFirebase).toHaveBeenCalledTimes(1);
  });
});

describe("accounts email verification and password reset", () => {
  const unverified = { uid: "u1", emailVerified: false };

  it("a new email account gets the verification link", async () => {
    sdk.createUserEmail.mockResolvedValue(unverified);
    api.createSession.mockResolvedValue({ ok: true, user, created: true });
    await signUp(
      { kind: "email", email: "a@b.test", password: "longenough" },
      "t",
    );
    expect(sdk.sendVerification).toHaveBeenCalledWith(unverified);
  });

  it("no link when sign-up fails or the address is already verified", async () => {
    sdk.createUserEmail.mockResolvedValue(unverified);
    api.createSession.mockResolvedValue({
      ok: false,
      status: 403,
      code: "turnstile_failed",
      message: "",
    });
    await signUp(
      { kind: "email", email: "a@b.test", password: "longenough" },
      "t",
    );
    api.createSession.mockResolvedValue({ ok: true, user, created: true });
    await signUp({ kind: "google" }, "t");
    expect(sdk.sendVerification).not.toHaveBeenCalled();
  });

  it("a failed send doesn't fail the sign-up", async () => {
    sdk.createUserEmail.mockResolvedValue(unverified);
    sdk.sendVerification.mockRejectedValue({ code: "auth/too-many-requests" });
    api.createSession.mockResolvedValue({ ok: true, user, created: true });
    expect(
      await signUp(
        { kind: "email", email: "a@b.test", password: "longenough" },
        "t",
      ),
    ).toMatchObject({ status: "signed-in" });
  });

  it("resend goes to the restored user", async () => {
    sdk.getRestoredUser.mockResolvedValue(unverified);
    expect(await resendVerification()).toEqual({ ok: true });
    expect(sdk.sendVerification).toHaveBeenCalledWith(unverified);

    sdk.sendVerification.mockRejectedValue({ code: "auth/too-many-requests" });
    expect(await resendVerification()).toEqual({
      ok: false,
      message: accountsCopy.firebase["auth/too-many-requests"],
    });

    sdk.getRestoredUser.mockResolvedValue(null);
    expect(await resendVerification()).toEqual({
      ok: false,
      message: accountsCopy.sessionExpired,
    });
  });

  it("refresh reloads, forces a new token and re-reads the account", async () => {
    sdk.getFreshUser.mockResolvedValue({ uid: "u1", emailVerified: true });
    api.getMe.mockResolvedValue({ ok: true, user });
    expect(await refreshVerification()).toBe(true);
    expect(sdk.getUserIdToken).toHaveBeenCalledWith(
      { uid: "u1", emailVerified: true },
      true,
    );
    expect(getAccountUser()).toEqual(user);
  });

  it("refresh trusts a verified Firebase user over a stale getMe", async () => {
    sdk.getFreshUser.mockResolvedValue({ uid: "u1", emailVerified: true });
    api.getMe.mockResolvedValue({
      ok: true,
      user: { ...user, displayName: "Stale Pug", emailVerified: false },
    });
    expect(await refreshVerification()).toBe(true);
    expect(getAccountUser()).toEqual({
      ...user,
      displayName: "Stale Pug",
      emailVerified: true,
    });
  });

  it("refresh stays unverified when Firebase and getMe both say so", async () => {
    sdk.getFreshUser.mockResolvedValue(unverified);
    api.getMe.mockResolvedValue({
      ok: true,
      user: { ...user, emailVerified: false },
    });
    expect(await refreshVerification()).toBe(false);
    expect(getAccountUser()?.emailVerified).toBe(false);
  });

  it("refresh is false and sets no user when getMe fails", async () => {
    setAccountUser(null);
    sdk.getFreshUser.mockResolvedValue({ uid: "u1", emailVerified: true });
    for (const status of [0, 503]) {
      api.getMe.mockResolvedValue({ ok: false, status, code: "", message: "" });
      expect(await refreshVerification()).toBe(false);
      expect(getAccountUser()).toBeNull();
    }
  });

  it("password reset reads the same whether or not the account exists", async () => {
    expect(await requestPasswordReset("a@b.test")).toEqual({ ok: true });
    expect(sdk.sendPasswordReset).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "x" }),
      "a@b.test",
    );
    sdk.sendPasswordReset.mockRejectedValue({ code: "auth/user-not-found" });
    expect(await requestPasswordReset("x@b.test")).toEqual({ ok: true });
    sdk.sendPasswordReset.mockRejectedValue({ code: "auth/invalid-email" });
    expect(await requestPasswordReset("nope")).toEqual({
      ok: false,
      message: accountsCopy.firebase["auth/invalid-email"],
    });
  });
});

describe("accounts delete account", () => {
  const order: string[] = [];
  beforeEach(() => {
    order.length = 0;
    setAccountUser(user);
    localStorage.setItem(SESSION_HINT_KEY, "1");
    sdk.getRestoredUser.mockResolvedValue(fbUser);
    sdk.reauthenticate.mockImplementation(
      async () => void order.push("reauth"),
    );
    sdk.getUserIdToken.mockImplementation(async (_u, refresh: boolean) => {
      order.push(`token:${refresh}`);
      return "fresh-token";
    });
    api.deleteMe.mockImplementation(async () => {
      order.push("api");
      return { ok: true };
    });
    sdk.deleteFirebaseUser.mockImplementation(
      async () => void order.push("firebase"),
    );
  });

  it("re-auths, deletes via the API with a fresh token, then Firebase", async () => {
    expect(await deleteAccount("pw")).toEqual({ ok: true });
    expect(order).toEqual(["reauth", "token:true", "api", "firebase"]);
    expect(sdk.reauthenticate).toHaveBeenCalledWith(fbUser, "pw");
    expect(api.deleteMe).toHaveBeenCalledWith({
      apiUrl: "https://api.example.test",
      idToken: "fresh-token",
    });
    expect(getAccountUser()).toBeNull();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it("a failed re-auth deletes nothing", async () => {
    sdk.reauthenticate.mockRejectedValue({ code: "auth/invalid-credential" });
    expect(await deleteAccount("bad")).toEqual({
      ok: false,
      message: accountsCopy.firebase["auth/invalid-credential"],
    });
    expect(api.deleteMe).not.toHaveBeenCalled();
    expect(sdk.deleteFirebaseUser).not.toHaveBeenCalled();
    expect(getAccountUser()).toEqual(user);
  });

  it("reauth_required from the API keeps the Firebase user", async () => {
    api.deleteMe.mockResolvedValue({
      ok: false,
      status: 401,
      code: "reauth_required",
      message: accountsCopy.api.reauthRequired,
    });
    expect(await deleteAccount("pw")).toEqual({
      ok: false,
      message: accountsCopy.api.reauthRequired,
    });
    expect(sdk.deleteFirebaseUser).not.toHaveBeenCalled();
    expect(getAccountUser()).toEqual(user);
  });

  it("Firebase delete failing after the API: deleted, signed out, with a notice", async () => {
    sdk.deleteFirebaseUser.mockRejectedValue({
      code: "auth/requires-recent-login",
    });
    expect(await deleteAccount("pw")).toEqual({
      ok: true,
      notice: accountsCopy.account.partiallyDeleted,
    });
    expect(sdk.signOutFirebase).toHaveBeenCalledTimes(1);
    expect(getAccountUser()).toBeNull();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it.each([
    "auth/user-not-found",
    "auth/user-token-expired",
    "auth/invalid-user-token",
  ])("Firebase user already gone (%s): success, signed out", async (code) => {
    sdk.deleteFirebaseUser.mockRejectedValue({ code });
    expect(await deleteAccount("pw")).toEqual({ ok: true });
    expect(sdk.signOutFirebase).toHaveBeenCalledTimes(1);
    expect(getAccountUser()).toBeNull();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
  });

  it("user gone and sign-out failing: still success", async () => {
    sdk.deleteFirebaseUser.mockRejectedValue({ code: "auth/user-not-found" });
    sdk.signOutFirebase.mockRejectedValue(new Error("offline"));
    expect(await deleteAccount("pw")).toEqual({ ok: true });
    expect(getAccountUser()).toBeNull();
  });

  it("signed out: nothing to delete", async () => {
    sdk.getRestoredUser.mockResolvedValue(null);
    expect(await deleteAccount()).toEqual({
      ok: false,
      message: accountsCopy.sessionExpired,
    });
    expect(api.deleteMe).not.toHaveBeenCalled();
  });

  it("reports how to re-auth", async () => {
    sdk.reauthKind.mockReturnValue("google");
    expect(await getReauthKind()).toBe("google");
    sdk.getRestoredUser.mockResolvedValue(null);
    expect(await getReauthKind()).toBeNull();
  });
});

describe("accounts email action links", () => {
  const firebaseError = (code: string): Error =>
    Object.assign(new Error(`Firebase: raw text (${code}).`), { code });

  beforeEach(() => {
    sdk.checkPasswordResetCode.mockResolvedValue(undefined);
    sdk.resetPassword.mockResolvedValue(undefined);
    sdk.applyEmailActionCode.mockResolvedValue(undefined);
    sdk.checkRecoverEmailCode.mockResolvedValue(undefined);
  });

  it("resetPassword: checks, then sets the new password", async () => {
    expect(await checkResetLink("code1")).toEqual({ ok: true });
    expect(sdk.checkPasswordResetCode).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "x" }),
      "code1",
    );
    expect(await finishPasswordReset("code1", "longenough")).toEqual({
      ok: true,
    });
    expect(sdk.resetPassword).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "x" }),
      "code1",
      "longenough",
    );
  });

  it("a short new password is refused without touching Firebase", async () => {
    const result = await finishPasswordReset("code1", "1234567");
    expect(result).toMatchObject({ ok: false, code: WEAK_PASSWORD });
    expect(sdk.resetPassword).not.toHaveBeenCalled();
  });

  it.each(["auth/invalid-action-code", "auth/expired-action-code"])(
    "%s: the fixed link text, never Firebase's",
    async (code) => {
      sdk.checkPasswordResetCode.mockRejectedValue(firebaseError(code));
      sdk.applyEmailActionCode.mockRejectedValue(firebaseError(code));
      for (const result of [
        await checkResetLink("c"),
        await applyVerifyEmailLink("c"),
        await applyRecoverEmailLink("c"),
      ]) {
        expect(result).toEqual({
          ok: false,
          code: LINK_INVALID,
          message: accountsCopy.action.linkInvalid,
        });
      }
    },
  );

  it("other errors get the fixed table text or the fallback", async () => {
    sdk.resetPassword.mockRejectedValue(
      firebaseError("auth/network-request-failed"),
    );
    expect(await finishPasswordReset("c", "longenough")).toEqual({
      ok: false,
      code: "",
      message: accountsCopy.firebase["auth/network-request-failed"],
    });
    sdk.resetPassword.mockRejectedValue(firebaseError("auth/something-new"));
    const result = await finishPasswordReset("c", "longenough");
    expect(result).toEqual({
      ok: false,
      code: "",
      message: accountsCopy.firebaseFallback,
    });
    expect(JSON.stringify(result)).not.toContain("raw text");
  });

  it("Firebase's own weak-password refusal maps to ours", async () => {
    sdk.resetPassword.mockRejectedValue(firebaseError("auth/weak-password"));
    expect(await finishPasswordReset("c", "longenough")).toMatchObject({
      ok: false,
      code: WEAK_PASSWORD,
    });
  });

  it("verifyEmail: applies the code, refreshes a signed-in account", async () => {
    sdk.getFreshUser.mockResolvedValue(fbUser);
    api.getMe.mockResolvedValue({ ok: true, user });
    expect(await applyVerifyEmailLink("c")).toEqual({ ok: true });
    expect(sdk.applyEmailActionCode).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "x" }),
      "c",
    );
    // signed out: nothing to refresh
    expect(api.getMe).not.toHaveBeenCalled();
    setAccountUser({ ...user, emailVerified: false });
    await applyVerifyEmailLink("c");
    expect(api.getMe).toHaveBeenCalledTimes(1);
    expect(getAccountUser()?.emailVerified).toBe(true);
  });

  it("recoverEmail: checks the code is a recover code before applying", async () => {
    expect(await applyRecoverEmailLink("c")).toEqual({ ok: true });
    expect(sdk.checkRecoverEmailCode).toHaveBeenCalledBefore(
      sdk.applyEmailActionCode,
    );
    sdk.checkRecoverEmailCode.mockRejectedValue(
      firebaseError("auth/invalid-action-code"),
    );
    sdk.applyEmailActionCode.mockClear();
    expect(await applyRecoverEmailLink("c")).toMatchObject({
      code: LINK_INVALID,
    });
    expect(sdk.applyEmailActionCode).not.toHaveBeenCalled();
  });
});
