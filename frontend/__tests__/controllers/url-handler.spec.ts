import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Difficulty, Mode, Mode2 } from "@monkeytype/schemas/shared";
import { compressToURI } from "lz-ts";
import * as UpdateConfig from "../../src/ts/config/setters";
import { Config } from "../../src/ts/config/store";
import * as Notifications from "../../src/ts/states/notifications";
import * as TestLogic from "../../src/ts/test/test-logic";
import * as TestState from "../../src/ts/states/test";
import * as Misc from "../../src/ts/utils/misc";
import { FunboxName } from "@monkeytype/schemas/configs";
import { CustomTextSettings } from "@monkeytype/schemas/results";
import {
  loadQuoteFromUrl,
  loadTestSettingsFromUrl,
} from "../../src/ts/controllers/url-handler";
import QuotesController from "../../src/ts/controllers/quotes-controller";
import * as DailyController from "../../src/ts/daily/controller";
import * as FeatureFlags from "../../src/ts/multiplayer/feature-flags";
import * as MultiplayerStore from "../../src/ts/multiplayer/store";
import { __resetQuoteLinkSession } from "../../src/ts/test/quote-link-session";

//mock modules to avoid dependencies
vi.mock("../../src/ts/test/test-logic", () => ({
  restart: vi.fn(),
}));

describe("url-handler", () => {
  describe("loadTestSettingsFromUrl", () => {
    const findGetParameterMock = vi.spyOn(Misc, "findGetParameter");

    const setConfigMock = vi.spyOn(UpdateConfig, "setConfig");
    const setSelectedQuoteIdMock = vi.spyOn(TestState, "setSelectedQuoteId");
    const restartTestMock = vi.spyOn(TestLogic, "restart");
    const notifySuccessMock = vi.spyOn(
      Notifications,
      "showSuccessNotification",
    );
    const notifyMock = vi.spyOn(Notifications, "showNoticeNotification");

    beforeEach(() => {
      [
        setConfigMock,
        findGetParameterMock,
        setSelectedQuoteIdMock,
        restartTestMock,
        notifySuccessMock,
        notifyMock,
      ].forEach((it) => it.mockClear());

      findGetParameterMock.mockImplementation((override) => override);
    });

    it("handles null", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue("null");

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(setConfigMock).not.toHaveBeenCalled();
    });
    it("handles mode2 as number", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(
        urlData({ mode: "time", mode2: 60 }),
      );

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(setConfigMock).toHaveBeenCalledWith("mode", "time", {
        nosave: true,
      });
      expect(setConfigMock).toHaveBeenCalledWith("time", 60, {
        nosave: true,
      });
      expect(restartTestMock).toHaveBeenCalled();
    });
    it("sets time", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(
        urlData({ mode: "time", mode2: "30" }),
      );

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(setConfigMock).toHaveBeenCalledWith("mode", "time", {
        nosave: true,
      });
      expect(setConfigMock).toHaveBeenCalledWith("time", 30, {
        nosave: true,
      });
      expect(restartTestMock).toHaveBeenCalled();
    });
    it("sets word count", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(
        urlData({ mode: "words", mode2: "50" }),
      );

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(setConfigMock).toHaveBeenCalledWith("mode", "words", {
        nosave: true,
      });
      expect(setConfigMock).toHaveBeenCalledWith("words", 50, {
        nosave: true,
      });
      expect(restartTestMock).toHaveBeenCalled();
    });
    it("sets quote length", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(
        urlData({ mode: "quote", mode2: "512" }),
      );

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(setConfigMock).toHaveBeenCalledWith("mode", "quote", {
        nosave: true,
      });
      expect(setConfigMock).toHaveBeenCalledWith("quoteLength", [-2]);
      expect(setSelectedQuoteIdMock).toHaveBeenCalledWith(512);
      expect(restartTestMock).toHaveBeenCalled();
    });
    it("sets punctuation", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(urlData({ punctuation: true }));

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(setConfigMock).toHaveBeenCalledWith("punctuation", true, {
        nosave: true,
      });
      expect(restartTestMock).toHaveBeenCalled();
    });
    it("sets numbers", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(urlData({ numbers: false }));

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(setConfigMock).toHaveBeenCalledWith("numbers", false, {
        nosave: true,
      });
      expect(restartTestMock).toHaveBeenCalled();
    });
    it("sets language", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(urlData({ language: "english" }));

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(setConfigMock).toHaveBeenCalledWith("language", "english", {
        nosave: true,
      });
      expect(restartTestMock).toHaveBeenCalled();
    });
    it("sets difficulty", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(urlData({ difficulty: "master" }));

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(setConfigMock).toHaveBeenCalledWith("difficulty", "master", {
        nosave: true,
      });
      expect(restartTestMock).toHaveBeenCalled();
    });
    it("sets funbox", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(
        urlData({ funbox: ["crt", "choo_choo"] }),
      );

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(setConfigMock).toHaveBeenCalledWith(
        "funbox",
        ["crt", "choo_choo"],
        {
          nosave: true,
        },
      );
      expect(restartTestMock).toHaveBeenCalled();
    });
    describe("applied settings notice lists the applied funboxes", () => {
      afterEach(() => vi.unstubAllGlobals());
      const noticeFor = (funbox: FunboxName[]): string => {
        findGetParameterMock.mockReturnValue(urlData({ funbox }));
        loadTestSettingsFromUrl("");
        return notifySuccessMock.mock.calls[0]?.[0] ?? "";
      };

      it("steam: leaves out poetry and wikipedia", () => {
        vi.stubGlobal("__PLATFORM__", "steam");
        const notice = noticeFor(["poetry", "mirror", "wikipedia"]);
        expect(notice).toContain("funbox: mirror");
        expect(notice).not.toContain("poetry");
        expect(notice).not.toContain("wikipedia");
      });

      it("steam: drops the funbox line when every funbox was filtered out", () => {
        vi.stubGlobal("__PLATFORM__", "steam");
        findGetParameterMock.mockReturnValue(
          urlData({ funbox: ["poetry", "wikipedia"], punctuation: true }),
        );
        loadTestSettingsFromUrl("");
        const notice = notifySuccessMock.mock.calls[0]?.[0] ?? "";
        expect(notice).toContain("punctuation: on");
        expect(notice).not.toContain("funbox");
      });

      it("steam: no notice at all when only unavailable funboxes were in the link", () => {
        vi.stubGlobal("__PLATFORM__", "steam");
        expect(noticeFor(["poetry"])).toBe("");
        expect(notifySuccessMock).not.toHaveBeenCalled();
      });

      it("web: still lists a link with only poetry and wikipedia", () => {
        expect(noticeFor(["poetry", "wikipedia"])).toContain(
          "funbox: poetry, wikipedia",
        );
      });

      it("web: unchanged, lists the URL value", () => {
        const notice = noticeFor(["poetry", "mirror", "wikipedia"]);
        expect(notice).toContain("funbox: poetry, mirror, wikipedia");
      });
    });
    it("sets funbox legacy", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(
        urlData({ funbox: "crt#choo_choo" }),
      );

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(setConfigMock).toHaveBeenCalledWith(
        "funbox",
        ["crt", "choo_choo"],
        {
          nosave: true,
        },
      );
      expect(restartTestMock).toHaveBeenCalled();
    });
    it("adds notification", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(
        urlData({
          mode: "time",
          mode2: "60",
          customText: {
            text: ["abcabc"],
            limit: { value: 5, mode: "time" },
            mode: "random",
            pipeDelimiter: true,
          },
          punctuation: true,
          numbers: true,
          language: "english",
          difficulty: "master",
          funbox: ["ascii", "crt"],
        }),
      );

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(notifySuccessMock).toHaveBeenCalledWith(expect.anything(), {
        durationMs: 10000,
        useInnerHtml: true,
      });
    });
    it("rejects invalid values", () => {
      //GIVEN
      findGetParameterMock.mockReturnValue(
        urlData({
          mode: "invalidMode",
          mode2: "invalidMode2",
          customText: {
            text: "invalid",
            limit: "invalid",
            mode: "invalid",
            pipeDelimiter: "invalid",
          },
          punctuation: "invalid",
          numbers: "invalid",
          language: "invalid",
          difficulty: "invalid",
          funbox: ["invalid"],
        } as any),
      );

      //WHEN
      loadTestSettingsFromUrl("");

      //THEN
      expect(notifyMock).toHaveBeenCalledWith(
        `Failed to load test settings from URL: JSON does not match schema: "0" invalid enum value. expected 'time' | 'words' | 'quote' | 'custom' | 'zen', received 'invalidmode', "1" needs to be a number or a number represented as a string e.g. "10"., "2.mode" invalid enum value. expected 'repeat' | 'random' | 'shuffle', received 'invalid', "2.pipeDelimiter" expected boolean, received string, "2.limit" expected object, received string, "2.text" expected array, received string, "3" expected boolean, received string, "4" expected boolean, received string, "6" invalid enum value. expected 'normal' | 'expert' | 'master', received 'invalid', "7" invalid input`,
      );
    });
  });
});

const urlData = (
  data: Partial<{
    mode: Mode | undefined;
    mode2: Mode2<any> | number;
    customText: CustomTextSettings;
    punctuation: boolean;
    numbers: boolean;
    language: string;
    difficulty: Difficulty;
    funbox: FunboxName[] | string;
  }>,
): string => {
  return compressToURI(
    JSON.stringify([
      data.mode ?? null,
      data.mode2 ?? null,
      data.customText ?? null,
      data.punctuation ?? null,
      data.numbers ?? null,
      data.language ?? null,
      data.difficulty ?? null,
      data.funbox ?? null,
    ]),
  );
};

describe("loadQuoteFromUrl", () => {
  const setConfigMock = vi.spyOn(UpdateConfig, "setConfig");
  const setSelectedQuoteIdMock = vi.spyOn(TestState, "setSelectedQuoteId");
  const restartTestMock = vi.spyOn(TestLogic, "restart");
  const getQuotesMock = vi.spyOn(QuotesController, "getQuotes");
  const getQuoteByIdMock = vi.spyOn(QuotesController, "getQuoteById");
  const flagMock = vi.spyOn(FeatureFlags, "isFlagEnabled");
  const kidsMock = vi.spyOn(MultiplayerStore, "kidsFlow");
  const dailyMock = vi.spyOn(DailyController, "isDailyActive");

  const visit = async (url: string): Promise<void> => {
    history.replaceState(null, "", url);
    await loadQuoteFromUrl();
  };
  const loaded = (): boolean => TestState.getLinkedQuoteId() !== undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    __resetQuoteLinkSession();
    getQuotesMock.mockResolvedValue({} as never);
    getQuoteByIdMock.mockImplementation((id: number) =>
      id === 5 ? ({ id } as never) : undefined,
    );
    flagMock.mockReturnValue(true);
    kidsMock.mockReturnValue(false);
    dailyMock.mockReturnValue(false);
    setSelectedQuoteIdMock.mockImplementation((v) => v);
    setConfigMock.mockImplementation(() => true);
  });
  afterEach(() => {
    history.replaceState(null, "", "/");
    __resetQuoteLinkSession();
  });

  it("loads a known quote id for this visit only and removes the param", async () => {
    await visit("/?quote=5&flags=none#x");
    // never saved: selectedQuoteId keeps the player's own pick
    expect(setSelectedQuoteIdMock).not.toHaveBeenCalled();
    expect(TestState.getLinkedQuoteId()).toBe(5);
    expect(TestState.getSelectedQuoteId()).toBe(5);
    expect(setConfigMock).toHaveBeenCalledWith("mode", "quote", {
      nosave: true,
    });
    expect(setConfigMock).toHaveBeenCalledWith("quoteLength", [-2], {
      nosave: true,
    });
    expect(restartTestMock).toHaveBeenCalledWith({ nosave: true });
    expect(window.location.search).toBe("?flags=none");
    expect(window.location.hash).toBe("#x");
  });

  it("unknown or malformed ids are ignored silently (param still removed)", async () => {
    for (const url of ["/?quote=6", "/?quote=abc", "/?quote=-1"]) {
      await visit(url);
      expect(window.location.search).toBe("");
    }
    expect(loaded()).toBe(false);
    expect(restartTestMock).not.toHaveBeenCalled();
  });

  it("quote list failing to load is ignored", async () => {
    getQuotesMock.mockRejectedValue(new Error("offline"));
    await visit("/?quote=5");
    expect(loaded()).toBe(false);
  });

  it("lang must match the current language", async () => {
    await visit("/?quote=5&lang=german");
    expect(loaded()).toBe(false);
    await visit("/?quote=5&lang=english");
    expect(loaded()).toBe(true);
  });

  it("ignored with the flag off, in the kids flow, during a daily, off the test page or with a room link", async () => {
    flagMock.mockReturnValue(false);
    await visit("/?quote=5");
    flagMock.mockReturnValue(true);
    kidsMock.mockReturnValue(true);
    await visit("/?quote=5");
    kidsMock.mockReturnValue(false);
    dailyMock.mockReturnValue(true);
    await visit("/?quote=5");
    dailyMock.mockReturnValue(false);
    await visit("/settings?quote=5");
    await visit("/?quote=5&room=ABCD");
    expect(window.location.search).toBe("?room=ABCD");
    expect(loaded()).toBe(false);
  });

  // QL-RACE (~1 in 6 production loads showed the saved quote): the link and
  // the test page's first restart both wait for the quote list; restart()
  // reads the quote id once it arrives and drops calls made while it runs
  describe("startup orderings", () => {
    type Deferred = { promise: Promise<void>; resolve: () => void };
    const defer = (): Deferred => {
      let resolve = (): void => undefined;
      const promise = new Promise<void>((r) => (resolve = r));
      return { promise, resolve };
    };
    const flush = async (): Promise<void> =>
      new Promise((r) => setTimeout(r, 0));

    let mounted: boolean;
    let initQuotes: Deferred;
    let linkQuotes: Deferred;
    let fadeIn: Deferred;
    /** quote id of each generated test */
    let played: number[];
    /** the player's saved quote id */
    let saved: number;
    const realMode = Config.mode;

    // restart(): no-op off the test page or while one runs; generates the
    // words (quote list, then the selected id), then fades in
    const fakeRestart = async (): Promise<void> => {
      if (!mounted || TestState.isTestRestarting()) return;
      TestState.setIsTestRestarting(true);
      await initQuotes.promise;
      const id = TestState.getSelectedQuoteId();
      TestState.setCurrentQuote({ id } as never);
      played.push(id);
      await fadeIn.promise;
      TestState.setIsTestRestarting(false);
    };
    const mount = (): void => {
      mounted = true;
      void fakeRestart();
    };
    const shown = (): number | undefined => TestState.getCurrentQuote()?.id;

    beforeEach(() => {
      mounted = false;
      initQuotes = defer();
      linkQuotes = defer();
      fadeIn = defer();
      played = [];
      saved = TestState.getSelectedQuoteId();
      expect(saved).not.toBe(5);
      restartTestMock.mockImplementation(fakeRestart);
      getQuotesMock.mockImplementation(async () => linkQuotes.promise as never);
      setConfigMock.mockImplementation((key, value) => {
        (Config as Record<string, unknown>)[key] = value;
        return true;
      });
      history.replaceState(null, "", "/?quote=5&lang=english");
    });
    afterEach(() => {
      TestState.setIsTestRestarting(false);
      TestState.setCurrentQuote(null);
      (Config as Record<string, unknown>)["mode"] = realMode;
      restartTestMock.mockReset();
    });

    it("first restart already generated the saved quote: restarts on the linked one", async () => {
      mount();
      initQuotes.resolve();
      await flush();
      expect(played).toEqual([saved]);
      const done = loadQuoteFromUrl();
      linkQuotes.resolve();
      await flush();
      expect(loaded()).toBe(true);
      fadeIn.resolve();
      await done;
      await flush();
      expect(played).toEqual([saved, 5]);
      expect(shown()).toBe(5);
      expect(window.location.search).toBe("");
      expect(setSelectedQuoteIdMock).not.toHaveBeenCalled();
    });

    it("link set while the first restart awaits the quote list: no second restart", async () => {
      mount();
      const done = loadQuoteFromUrl();
      linkQuotes.resolve();
      await flush();
      initQuotes.resolve();
      fadeIn.resolve();
      await done;
      await flush();
      expect(played).toEqual([5]);
      expect(shown()).toBe(5);
    });

    it("link handled before the test page mounts: the mount restart plays it", async () => {
      linkQuotes.resolve();
      await loadQuoteFromUrl();
      mount();
      initQuotes.resolve();
      fadeIn.resolve();
      await flush();
      expect(played).toEqual([5]);
      expect(shown()).toBe(5);
    });

    it("link after the first restart ended: restarts on the linked quote", async () => {
      mount();
      initQuotes.resolve();
      fadeIn.resolve();
      await flush();
      expect(TestState.isTestRestarting()).toBe(false);
      linkQuotes.resolve();
      await loadQuoteFromUrl();
      await flush();
      expect(played).toEqual([saved, 5]);
      expect(shown()).toBe(5);
    });

    it("player picked another quote meanwhile: no restart for the link", async () => {
      mount();
      initQuotes.resolve();
      const done = loadQuoteFromUrl();
      linkQuotes.resolve();
      await flush();
      TestState.setLinkedQuoteId(undefined);
      fadeIn.resolve();
      await done;
      await flush();
      expect(played).toEqual([saved]);
    });
  });

  it("no ?quote= -> nothing, URL untouched", async () => {
    await visit("/?flags=none");
    expect(window.location.search).toBe("?flags=none");
    expect(getQuotesMock).not.toHaveBeenCalled();
  });
});
