import * as TestLogic from "../../test/test-logic";
import { toggleResultWords } from "../../test/words-history";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../states/notifications";
import * as TestWords from "../../test/test-words";
import { Config } from "../../config/store";
import * as PractiseWords from "../../test/practise-words";
import { Command, CommandsSubgroup } from "../types";
import { getInputHistory } from "../../test/events/stats";
import {
  getCurrentQuote,
  getLastEventLog,
  getLastResult,
  getResultVisible,
} from "../../states/test";
import { buildQuoteLink } from "../../test/quote-link";
import { isFlagEnabled } from "../../multiplayer/feature-flags";
import { kidsFlow } from "../../multiplayer/store";
import { isDailyActive } from "../../daily/controller";
import { isRaceRestartLocked } from "../../multiplayer/engine-hooks";
import { showModal } from "../../states/modals";
import {
  captureAndCopyToClipboard,
  captureAndDownload,
} from "../../test/screenshot";
import { resultCardAvailable } from "../../components/pages/test/result/result-card/availability";

const practiceSubgroup: CommandsSubgroup = {
  title: "Practice words...",
  list: [
    {
      id: "practiseWordsMissed",
      display: "missed",
      exec: (): void => {
        PractiseWords.init("words", false);
        void TestLogic.restart({
          practiseMissed: true,
        });
      },
    },
    {
      id: "practiseWordsSlow",
      display: "slow",
      exec: (): void => {
        PractiseWords.init("off", true);
        void TestLogic.restart({
          practiseMissed: true,
        });
      },
    },
    {
      id: "practiseWordsBoth",
      display: "both",
      exec: (): void => {
        PractiseWords.init("words", true);
        void TestLogic.restart({
          practiseMissed: true,
        });
      },
    },
    {
      id: "practiseWordsCustom",
      display: "custom...",
      opensModal: true,
      exec: (): void => {
        showModal("PractiseWords");
      },
    },
  ],
};

const commands: Command[] = [
  {
    id: "nextTest",
    display: "Next test",
    alias: "restart start begin type test typing",
    icon: "fa-chevron-right",
    available: (): boolean => {
      return getResultVisible() && !isRaceRestartLocked();
    },
    // Does not post a leaderboard score. Only Submit score does.
    exec: (): void => {
      void TestLogic.restart();
    },
  },
  {
    id: "repeatTest",
    display: "Repeat test",
    icon: "fa-sync-alt",
    exec: (): void => {
      void TestLogic.restart({
        withSameWordset: true,
      });
    },
    available: (): boolean => {
      return getResultVisible() && !isRaceRestartLocked();
    },
  },
  {
    // raceAgain flag: a ?quote= link (url-handler opens it)
    id: "copyQuoteLink",
    display: "Copy link to this quote",
    icon: "fa-link",
    alias: "share quote url",
    exec: (): void => {
      const quote = getCurrentQuote();
      if (quote === null) return;
      const link = buildQuoteLink(
        window.location.origin,
        quote.id,
        quote.language,
      );
      navigator.clipboard.writeText(link).then(
        () => showSuccessNotification("Link copied to clipboard"),
        () => showErrorNotification("Failed to copy link"),
      );
    },
    available: (): boolean =>
      getResultVisible() &&
      isFlagEnabled("raceAgain") &&
      !kidsFlow() &&
      !isDailyActive() &&
      getLastResult()?.mode === "quote" &&
      getCurrentQuote() !== null,
  },
  {
    id: "practiseWords",
    display: "Practice words...",
    icon: "fa-exclamation-triangle",
    subgroup: practiceSubgroup,
    available: (): boolean => {
      return getResultVisible() && !isRaceRestartLocked();
    },
  },
  {
    id: "toggleWordHistory",
    display: "Toggle word history",
    icon: "fa-align-left",
    exec: (): void => {
      toggleResultWords();
    },
    available: (): boolean => {
      return getResultVisible();
    },
  },
  {
    id: "copyScreenshot",
    display: "Copy screenshot to clipboard",
    icon: "fa-copy",
    alias: "copy image clipboard",
    exec: (): void => {
      setTimeout(() => {
        void captureAndCopyToClipboard();
      }, 500);
    },
    available: (): boolean => {
      return getResultVisible();
    },
  },
  {
    id: "downloadScreenshot",
    display: "Download screenshot",
    icon: "fa-download",
    alias: "save image download file",
    exec: (): void => {
      setTimeout(async () => {
        void captureAndDownload();
      }, 500);
    },
    available: (): boolean => {
      return getResultVisible();
    },
  },
  {
    id: "openResultCard",
    display: "Open result card",
    icon: "fa-share-alt",
    alias: "share card image",
    opensModal: true,
    exec: (): void => {
      showModal("ResultCard");
    },
    available: (): boolean => getResultVisible() && resultCardAvailable(),
  },
  {
    id: "copyResultCard",
    display: "Copy result card to clipboard",
    icon: "fa-copy",
    alias: "share card image clipboard",
    exec: (): void => {
      void import("../../components/pages/test/result/result-card/export").then(
        async ({ runCardCommand }) => runCardCommand("copy"),
      );
    },
    available: (): boolean => getResultVisible() && resultCardAvailable(),
  },
  {
    id: "downloadResultCard",
    display: "Download result card",
    icon: "fa-download",
    alias: "share card image save file",
    exec: (): void => {
      void import("../../components/pages/test/result/result-card/export").then(
        async ({ runCardCommand }) => runCardCommand("download"),
      );
    },
    available: (): boolean => getResultVisible() && resultCardAvailable(),
  },
  {
    id: "copyWordsToClipboard",
    display: "Copy words to clipboard",
    icon: "fa-copy",
    exec: (): void => {
      const eventLog = getLastEventLog();
      if (eventLog === null) {
        showErrorNotification("No event log found!");
        return;
      }

      const inputHistory = getInputHistory(eventLog);
      const words =
        Config.mode === "zen"
          ? inputHistory.join("")
          : TestWords.words
              .get()
              .slice(0, inputHistory.length)
              .map((word) => word.textWithCommit)
              .join("");

      navigator.clipboard.writeText(words).then(
        () => {
          showSuccessNotification("Copied to clipboard");
        },
        () => {
          showErrorNotification("Failed to copy!");
        },
      );
    },
    available: (): boolean => {
      return getResultVisible();
    },
  },
];
export default commands;
