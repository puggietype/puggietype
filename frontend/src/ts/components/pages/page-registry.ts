import { Component, lazy } from "solid-js";

import { NotFoundPage } from "./404Page";
import { LoadingPage } from "./LoadingPage";
import { PageRegistry } from "./Pages";
import { TestPage } from "./test/TestPage";

// the test page is the landing page; every other page (and its deps such as
// chart.js and tanstack form) loads on first visit to keep the boot bundle small
function lazyPage<T extends Record<string, unknown>>(
  load: () => Promise<T>,
  name: keyof T,
): Component {
  return lazy(async () =>
    load().then((m) => ({ default: m[name] as Component })),
  );
}

const SettingsPage = lazyPage(
  async () =>
    // steam flavor: the shared page plus steam-only game settings. Inline
    // define check so the web build keeps only the shared page.
    typeof __PLATFORM__ !== "undefined" && __PLATFORM__ === "steam"
      ? import("./settings/SteamSettingsPage")
      : import("./settings/SettingsPage"),
  "SettingsPage",
);
const AboutPage = lazyPage(async () => import("./AboutPage"), "AboutPage");
const AccountPage = lazyPage(
  async () => import("./account/AccountPage"),
  "AccountPage",
);
const LoginPage = lazyPage(
  async () => import("./login/LoginPage"),
  "LoginPage",
);
const ProfilePage = lazyPage(
  async () => import("./profile/ProfilePage"),
  "ProfilePage",
);
const ProfileSearchPage = lazyPage(
  async () => import("./profile/ProfileSearchPage"),
  "ProfileSearchPage",
);
const AccountSettingsPage = lazyPage(
  async () => import("./account-settings/AccountSettingsPage"),
  "AccountSettingsPage",
);
const LeaderboardPage = lazyPage(
  async () => import("./leaderboard/LeaderboardRoute"),
  "LeaderboardRoute",
);
const FriendsPage = lazyPage(
  async () => import("./connections/FriendsPage"),
  "FriendsPage",
);
const StatsPage = lazyPage(
  async () => import("./stats/StatsPage"),
  "StatsPage",
);
const RacePage = lazyPage(
  async () => import("../../multiplayer/components/RacePage"),
  "RacePage",
);

/** Every page's component and wrapper options, rendered by `Pages`. */
export const pageRegistry: PageRegistry = {
  loading: {
    component: LoadingPage,
    class:
      "grid h-full w-full content-center items-center gap-4 place-self-center text-center",
  },
  test: { component: TestPage, class: "full-width content-grid" },
  settings: { component: SettingsPage },
  about: { component: AboutPage, class: "full-width" },
  account: { component: AccountPage, needsAuthentication: true },
  // inline so an off build drops the import (and the chunk) entirely
  login: {
    component: __FEATURE_ACCOUNTS__
      ? lazyPage(
          async () => import("../../accounts/ui/SignInPage"),
          "SignInPage",
        )
      : LoginPage,
  },
  // accounts email action links; the route only exists with the flag on
  accountAction: {
    component: __FEATURE_ACCOUNTS__
      ? lazyPage(
          async () => import("../../accounts/ui/AccountActionPage"),
          "AccountActionPage",
        )
      : NotFoundPage,
  },
  profile: { component: ProfilePage },
  profileSearch: { component: ProfileSearchPage },
  404: { component: NotFoundPage },
  stats: { component: StatsPage },
  accountSettings: { component: AccountSettingsPage },
  leaderboards: { component: LeaderboardPage },
  friends: { component: FriendsPage },
  race: { component: RacePage, class: "full-width content-grid" },
};
