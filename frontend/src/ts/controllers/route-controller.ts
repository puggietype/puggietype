import { onSpaRouteChange } from "../analytics/ga4";
import * as PageController from "./page-controller";
import { onDOMReady } from "../utils/dom";
import { isAuthAvailable } from "../firebase";
import { getActivePage, isAuthenticated } from "../states/core";
import { isFunboxActive } from "../test/funbox/list";
import { showNoticeNotification } from "../states/notifications";
import { navigationEvent, type NavigateOptions } from "../events/navigation";
import { authEvent } from "../events/auth";
import { isRouteHidden } from "../constants/standalone";
import { captureActionLink } from "../accounts/action-link";
import { isRaceActive } from "../multiplayer/engine-hooks";
import { leaveRoom } from "../multiplayer/race";
import { room } from "../multiplayer/store";
import { restart as restartTest } from "../test/test-logic";
import { statsEnabled } from "../stats/enabled";
import {
  isTestRestarting,
  isResultCalculating,
  isTestActive,
} from "../states/test";

//source: https://www.youtube.com/watch?v=OstALBk-jTc
// https://www.youtube.com/watch?v=OstALBk-jTc

function pathToRegex(path: string): RegExp {
  return new RegExp(`^${path.replace(/\//g, "\\/").replace(/:\w+/g, "(.+)")}$`);
}

function getParams(match: {
  route: Route;
  result: RegExpMatchArray;
}): Record<string, string> {
  const values = match.result.slice(1);
  const keys = Array.from(match.route.path.matchAll(/:(\w+)/g)).map(
    (result) => result[1],
  );

  const a = keys.map((key, index) => [key, values[index]]);
  return Object.fromEntries(a) as Record<string, string>;
}

type Route = {
  path: string;
  load: (
    params: Record<string, string>,
    navigateOptions: NavigateOptions,
  ) => Promise<void>;
};

const route404: Route = {
  path: "404",
  load: async (_params, options) => {
    await PageController.change("404", options);
  },
};

// NOTE: whenever adding a route add the pathname to the `firebase.json` rewrite rule
const routes: Route[] = [
  {
    path: "/",
    load: async (_params, options) => {
      await PageController.change("test", options);
    },
  },
  {
    path: "/verify",
    load: async (_params, options) => {
      await PageController.change("test", options);
    },
  },
  {
    path: "/leaderboards",
    load: async (_params, options) => {
      await PageController.change("leaderboards", options);
    },
  },
  {
    path: "/about",
    load: async (_params, options) => {
      await PageController.change("about", options);
    },
  },
  {
    path: "/settings",
    load: async (_params, options) => {
      await PageController.change("settings", options);
    },
  },
  {
    path: "/login",
    load: async (_params, options) => {
      // accounts sign-in page shows its own signed-in state
      if (__FEATURE_ACCOUNTS__) {
        await PageController.change("login", options);
        return;
      }
      if (!isAuthAvailable()) {
        await navigate("/", options);
        return;
      }
      if (isAuthenticated()) {
        await navigate("/account", options);
        return;
      }
      await PageController.change("login", options);
    },
  },
  // accounts (VITE_FEATURE_ACCOUNTS): Firebase email action links. Gated
  // inline so an off build has no such route (it 404s as before). Pages
  // rewrites it via accountsRedirects (vite-plugins/accounts-env.ts); the
  // firebase.json `account{,/**}` rewrite already covers it
  ...(__FEATURE_ACCOUNTS__
    ? [
        {
          path: "/account/action",
          load: async (_params, options) => {
            // before anything renders or reads the URL: the oobCode stays
            // in memory only
            captureActionLink();
            await PageController.change("accountAction", options);
          },
        } satisfies Route,
      ]
    : []),
  {
    path: "/account",
    load: async (_params, options) => {
      if (!isAuthAvailable()) {
        await navigate("/", options);
        return;
      }
      if (!isAuthenticated()) {
        await navigate("/login", options);
        return;
      }
      await PageController.change("account", options);
    },
  },
  {
    path: "/account-settings",
    load: async (_params, options) => {
      if (!isAuthAvailable()) {
        await navigate("/", options);
        return;
      }
      if (!isAuthenticated()) {
        await navigate("/login", options);
        return;
      }
      await PageController.change("accountSettings", options);
    },
  },
  {
    path: "/profile",
    load: async (_params, options) => {
      await PageController.change("profileSearch", options);
    },
  },
  {
    path: "/profile/:uidOrName",
    load: async (params, options) => {
      await PageController.change("profile", {
        ...options,
        force: true,
        params: {
          uidOrName: params["uidOrName"] as string,
        },
        data: options.data,
      });
    },
  },
  {
    path: "/race",
    load: async (_params, options) => {
      await PageController.change("race", { ...options, params: {} });
    },
  },
  {
    path: "/r/:code",
    load: async (params, options) => {
      await PageController.change("race", {
        ...options,
        force: true,
        params: { code: params["code"] as string },
      });
    },
  },
  {
    path: "/friends",
    load: async (_params, options) => {
      if (!isAuthAvailable()) {
        await navigate("/", options);
        return;
      }
      if (!isAuthenticated()) {
        await navigate("/login", options);
        return;
      }

      await PageController.change("friends", options);
    },
  },
  {
    // personalStats flag off (?flags=none) or kids flow shows the 404 page
    path: "/stats",
    load: async (_params, options) => {
      await PageController.change(statsEnabled() ? "stats" : "404", options);
    },
  },
];

function sameOriginPathUrl(url: string): string {
  // `//r//X` is a path, but pushState treats a leading `//` as a
  // protocol-relative URL and throws SecurityError.
  if (url.startsWith("//")) return `/${url.replace(/^\/+/, "")}`;
  return url;
}

export async function navigate(
  url = window.location.pathname +
    window.location.search +
    window.location.hash,
  options = {} as NavigateOptions,
): Promise<void> {
  url = sameOriginPathUrl(url);
  if (
    !options.force &&
    (isTestRestarting() ||
      isResultCalculating() ||
      PageController.isNavigating())
  ) {
    console.debug(
      `navigate: ${url} ignored, page is busy (testRestarting: ${isTestRestarting()}, resultCalculating: ${isResultCalculating()}, navigating: ${PageController.isNavigating()})`,
    );
    return;
  }

  // multiplayer hook: stay on the test page until the race is done
  if (
    !options.force &&
    isRaceActive() &&
    new URL(url, location.origin).pathname !== "/"
  ) {
    showNoticeNotification(
      "Finish the race first, or leave it from the race bar.",
    );
    return;
  }

  // multiplayer hook: choosing solo (logo / test link -> "/") while in a
  // room means leaving it. Otherwise the race keeps running on the test page
  // (opponent carets idle at the start of the words look like a ghost caret)
  // and a host start/rematch would pull this tab back into a race.
  if (
    !options.force &&
    room() !== undefined &&
    new URL(url, location.origin).pathname === "/"
  ) {
    if (isRaceActive()) {
      if (!confirm("Leave the race and start a solo test?")) return;
      leaveRoom();
      // the test page is already showing: regenerate a solo test
      void restartTest();
      return;
    }
    leaveRoom();
  }

  const noQuit = isFunboxActive("no_quit");
  if (isTestActive() && noQuit) {
    showNoticeNotification(
      "No quit funbox is active. Please finish the test.",
      {
        important: true,
      },
    );
    //todo: figure out if this was ever used
    // event?.preventDefault();
    return;
  }

  url = url.replace(/\/$/, "");
  if (url === "") url = "/";

  // only push to history if we're navigating to a different URL
  const currentUrl = new URL(window.location.href);
  const targetUrl = new URL(url, window.location.origin);

  if (
    currentUrl.pathname + currentUrl.search + currentUrl.hash !==
    targetUrl.pathname + targetUrl.search + targetUrl.hash
  ) {
    history.pushState(null, "", url);
  }

  await router(options);
}

async function router(options = {} as NavigateOptions): Promise<void> {
  // standalone builds have no account routes: they fall through to 404
  const matches = routes
    .filter((r) => !isRouteHidden(r.path))
    .map((r) => {
      return {
        route: r,
        result: location.pathname.match(pathToRegex(r.path)),
      };
    });

  const match = matches.find((m) => m.result !== null) as {
    route: Route;
    result: RegExpMatchArray;
  };

  if (match === undefined) {
    await route404.load(
      {},
      {
        force: true,
      },
    );
  } else {
    await match.route.load(getParams(match), options);
  }
  onSpaRouteChange();
}

window.addEventListener("popstate", () => {
  void onPopState();
});

/**
 * Browser back/forward. Mid-race (LR-02) it leaves the race cleanly: the
 * history move already happened and a confirm() from popstate is unreliable
 * (browsers may suppress or auto-dismiss it), so we send the leave, put the
 * URL on home ("/") and show a fresh solo test there. Landing on the race's
 * /r/CODE entry instead would rejoin the room as a sitter.
 */
export async function onPopState(): Promise<void> {
  if (isRaceActive() && room() !== undefined) {
    leaveRoom();
    if (location.pathname !== "/") history.replaceState(null, "", "/");
    showNoticeNotification("You left the race.");
    if (getActivePage() === "test") {
      // the test page is already showing: regenerate a solo test
      await restartTest();
    } else {
      await router({ force: true });
    }
    return;
  }
  await router();
}

onDOMReady(() => {
  document.body.addEventListener("click", (e) => {
    const target = e?.target as HTMLLinkElement;
    if (target.matches("[router-link]") && target?.href) {
      e.preventDefault();
      // data-app-path: in-app route of a link whose href is a crawlable url
      void navigate(target.dataset["appPath"] ?? target.href);
    }
  });
});

navigationEvent.subscribe(({ url, options }) => {
  void navigate(url, options);
});

authEvent.subscribe((event) => {
  if (event.type === "authStateChanged") {
    let keyframes = [
      {
        percentage: 90,
        durationMs: 1000,
        text: "Downloading user data...",
      },
    ];

    //undefined means navigate to whatever the current window.location.pathname is
    void navigate(undefined, {
      force: true,
      loadingOptions: {
        loadingMode: () => {
          if (event.data.isUserSignedIn) {
            return "sync";
          } else {
            return "none";
          }
        },
        loadingPromise: async () => {
          await event.data.loadPromise;
        },
        style: "bar",
        keyframes: keyframes,
      },
    }).finally(() => {
      document.body.classList.remove("loading");
    });
  }
});
