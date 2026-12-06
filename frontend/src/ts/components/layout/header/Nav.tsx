import { useQuery } from "@tanstack/solid-query";
import {
  createMemo,
  createSignal,
  JSXElement,
  onCleanup,
  Show,
} from "solid-js";
import { insert } from "solid-js/web";

import { AccountsNavButton } from "../../../accounts/ui/AccountsNavButton";
import { usePendingConnectionsQuery } from "../../../collections/connections";
import { restartTestEvent } from "../../../events/test";
import { createEffectOn } from "../../../hooks/effects";
import { useRefWithUtils } from "../../../hooks/useRefWithUtils";
import { MULTIPLAYER_ENABLED } from "../../../multiplayer/flags";
import { leaderboardsOn, serverFeatures } from "../../../multiplayer/store";
import { PageName } from "../../../pages/page";
import { prefetchLeaderboardPage } from "../../../queries/prefetch";
import { getServerConfigurationQueryOptions } from "../../../queries/server-configuration";
import { getActivePage } from "../../../states/core";
import {
  getAccountButtonSpinner,
  getAnimatedLevel,
  setAnimatedLevel,
} from "../../../states/header";
import { showModal } from "../../../states/modals";
import { getSnapshot } from "../../../states/snapshot";
import { getFocus } from "../../../states/test";
import { statsEnabled } from "../../../stats/enabled";
import { FaSolidIcon } from "../../../types/font-awesome";
import { cn } from "../../../utils/cn";
import { isStandalone } from "../../../utils/env";
import { getLevelFromTotalXp } from "../../../utils/levels";
import { Anime } from "../../common/anime";
import { AnimePresence } from "../../common/anime/AnimePresence";
import { Button } from "../../common/Button";
import { Fa } from "../../common/Fa";
import { NotificationBubble } from "../../common/NotificationBubble";
import { User } from "../../common/User";
import { AccountMenu } from "./AccountMenu";
import { AccountXpBar } from "./AccountXpBar";

// icon + visible label; height matches the old icon-only buttons (36px).
// short labels below 1100px: icon stacked over a tiny label so every item stays labelled
// on touch screens and iPad portrait; 1100px+: icon and label side by side
const navItemClass =
  "inline-flex h-9 flex-col items-center justify-center gap-[0.15em] px-[0.3em] py-0 leading-[1.25] whitespace-nowrap min-[1100px]:h-min min-[1100px]:flex-row min-[1100px]:gap-[0.35em] min-[1100px]:px-[0.5em] min-[1100px]:py-[0.5em]";
const labelClass =
  "text-[0.6em] leading-none lowercase min-[1100px]:text-em-sm min-[1100px]:leading-[inherit]";

/** full label from 1100px up, optional shorter one below */
function NavLabel(props: { label: string; short?: string }): JSXElement {
  return (
    <Show
      when={props.short !== undefined && props.short !== props.label}
      fallback={<span class={labelClass}>{props.label}</span>}
    >
      <span class={cn(labelClass, "min-[1100px]:hidden")}>{props.short}</span>
      <span class={cn(labelClass, "hidden min-[1100px]:inline")}>
        {props.label}
      </span>
    </Show>
  );
}

const focusClass = (): string | false =>
  getFocus() && "opacity-(--nav-focus-opacity)";

function NavLink(props: {
  href: string;
  /** in-app route when it differs from the crawlable href */
  appPath?: string;
  icon: FaSolidIcon;
  label: string;
  navItem: string;
  page: PageName;
  testId?: string;
  /** shorter visible label below 1100px */
  shortLabel?: string;
  /** static page outside the app: plain same-tab link, no router */
  fullPageLoad?: boolean;
  onClick?: () => void;
  onMouseEnter?: () => void;
}): JSXElement {
  const isActive = (): boolean => getActivePage() === props.page;
  return (
    <Button
      variant="text"
      fa={{ icon: props.icon, fixedWidth: true }}
      {...(props.fullPageLoad === true
        ? { sameTarget: true as const }
        : { "router-link": true as const })}
      href={props.href}
      ariaCurrent={isActive() ? "page" : undefined}
      class={cn(
        navItemClass,
        isActive() && "[--themable-button-text:var(--main-color)]",
        focusClass(),
      )}
      dataset={{
        "data-nav-item": props.navItem,
        ...(props.testId !== undefined ? { "data-testid": props.testId } : {}),
        ...(props.appPath !== undefined
          ? { "data-app-path": props.appPath }
          : {}),
      }}
      onClick={() => props.onClick?.()}
      onMouseEnter={() => props.onMouseEnter?.()}
    >
      <NavLabel label={props.label} short={props.shortLabel} />
    </Button>
  );
}

export function Nav(): JSXElement {
  const [getAccountMenuOpen, setAccountMenuOpen] = createSignal(false);
  const isCoarse = () => window.matchMedia("(pointer: coarse)").matches;
  const [accountMenuRef, accountMenuEl] = useRefWithUtils<HTMLDivElement>();

  const pendingConnections = usePendingConnectionsQuery();

  const handleClickOutside = (e: MouseEvent) => {
    const el = accountMenuEl();
    if (getAccountMenuOpen() && el && !el.native.contains(e.target as Node)) {
      setAccountMenuOpen(false);
    }
  };
  document.addEventListener("click", handleClickOutside);
  onCleanup(() => document.removeEventListener("click", handleClickOutside));

  const buttonClass = () =>
    cn("aspect-square", {
      "opacity-(--nav-focus-opacity)": getFocus(),
    });

  createEffectOn(getSnapshot, (snapshot) => {
    if (snapshot === undefined) {
      setAnimatedLevel(0);
      return;
    }
    setAnimatedLevel(getLevelFromTotalXp(snapshot.xp ?? 0));
  });

  const showFriendsNotificationBubble = createMemo((): boolean => {
    return pendingConnections().length > 0;
  });

  const showAlertsNotificationBubble = createMemo((): boolean => {
    const snapshot = getSnapshot();
    if (snapshot === undefined) return false;

    return snapshot.inboxUnreadSize > 0;
  });

  const serverConfig = useQuery(() => getServerConfigurationQueryOptions());
  const showLoginButton = (): boolean =>
    !isStandalone() && (serverConfig.data?.users.signUp ?? true);

  const nav = (
    <nav
      class={cn(
        "z-5 flex w-full items-center gap-0 min-[340px]:gap-1 md:gap-1 min-[1100px]:gap-2",
      )}
    >
      <NavLink
        href="/"
        icon="fa-keyboard"
        label="solo"
        navItem="test"
        page="test"
        onClick={() => {
          if (getActivePage() === "test") restartTestEvent.dispatch();
        }}
      />
      <Show when={MULTIPLAYER_ENABLED}>
        <NavLink
          href="/race"
          icon="fa-flag-checkered"
          label="multiplayer"
          shortLabel="multi"
          navItem="race"
          page="race"
          testId="nav-race"
        />
      </Show>
      <Show
        when={
          !isStandalone() || leaderboardsOn() || serverFeatures() === undefined
        }
        fallback={
          // only when the game server reported leaderboards off: a visible,
          // inert placeholder. unknown (not connected yet) counts as on: the
          // solo page never calls connect(), so treating unknown as off left
          // this item unclickable on the landing page. /leaderboards
          // (LeaderboardRoute) handles the age gate, checking and "not
          // available" states itself
          <span
            role="link"
            aria-disabled="true"
            data-nav-item="leaderboards-soon"
            class={cn(
              navItemClass,
              "cursor-default text-sub opacity-60 transition-opacity duration-125 select-none",
              focusClass(),
            )}
          >
            <Fa icon="fa-crown" fixedWidth />
            <NavLabel label="leaderboard" short="ranks" />
          </span>
        }
      >
        <NavLink
          href="/leaderboards"
          icon="fa-crown"
          label="leaderboard"
          navItem="leaderboards"
          page="leaderboards"
          shortLabel="ranks"
          onMouseEnter={() => {
            // classic api only; standalone ranks come from the game server
            if (!isStandalone() && !leaderboardsOn()) prefetchLeaderboardPage();
          }}
        />
      </Show>
      {/* web: the static guides index (not an app route, so a full page
          load). steam serves extensionless paths as the spa, so there it
          keeps the in-app about page; /about 301s to /guide/about on a full
          load, so crawlers of that href still get the canonical page */}
      <Show
        when={typeof __PLATFORM__ !== "undefined" && __PLATFORM__ === "steam"}
        fallback={
          <NavLink
            href="/guide/"
            icon="fa-book"
            label="guides"
            navItem="guides"
            page="about"
            fullPageLoad
          />
        }
      >
        <NavLink
          href="/guide/about"
          appPath="/about"
          icon="fa-book"
          label="guides"
          navItem="about"
          page="about"
        />
      </Show>
      {/* personalStats flag; hidden in the kids flow */}
      <Show when={statsEnabled()}>
        <NavLink
          href="/stats"
          icon="fa-chart-line"
          label="stats"
          navItem="stats"
          page="stats"
          testId="nav-stats"
        />
      </Show>
      <NavLink
        href="/settings"
        icon="fa-cog"
        label="settings"
        navItem="settings"
        page="settings"
      />
      <div class="grow"></div>
      {/* alerts, login and the account menu need a backend */}
      <Show when={!isStandalone()}>
        <Button
          variant="text"
          fa={{
            icon: "fa-bell",
            fixedWidth: true,
          }}
          balloon={{ text: "notifications", position: "down" }}
          dataset={{
            "data-nav-item": "alerts",
          }}
          onClick={() => {
            showModal("Alerts");
          }}
          class={cn(buttonClass(), "relative")}
        >
          <NotificationBubble
            variant="fromCorner"
            show={showAlertsNotificationBubble()}
          />
        </Button>
        <AnimePresence exitBeforeEnter>
          <Show
            when={getSnapshot()}
            fallback={
              <Anime
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, duration: 125 }}
                exit={{ opacity: 0, duration: 125 }}
              >
                <Show when={showLoginButton()}>
                  <Button
                    variant="text"
                    href="/login"
                    balloon={{ text: "login", position: "down" }}
                    dataset={{
                      "data-nav-item": "login",
                    }}
                    fa={{
                      icon: "fa-user",
                      variant: "regular",
                      fixedWidth: true,
                    }}
                    router-link
                    class={buttonClass()}
                  />
                </Show>
              </Anime>
            }
          >
            {(snap) => (
              <Anime
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, duration: 125 }}
                exit={{ opacity: 0, duration: 125 }}
              >
                <div
                  ref={accountMenuRef}
                  class={cn(
                    "relative",
                    !getFocus() &&
                      "hover:**:data-[ui-element='accountMenu']:pointer-events-auto hover:**:data-[ui-element='accountMenu']:opacity-100",
                    "has-focus-visible:**:data-[ui-element='accountMenu']:pointer-events-auto has-focus-visible:**:data-[ui-element='accountMenu']:opacity-100",
                    getAccountMenuOpen() &&
                      "**:data-[ui-element='accountMenu']:pointer-events-auto **:data-[ui-element='accountMenu']:opacity-100",
                  )}
                  // oxlint-disable-next-line react/no-unknown-property
                  on:click={(e: MouseEvent) => {
                    if (isCoarse()) {
                      if (e.target instanceof HTMLAnchorElement) {
                        if (e.target.dataset["navItem"] === "account") {
                          e.preventDefault();
                          e.stopPropagation();
                        }
                        setAccountMenuOpen((prev) => !prev);
                      }
                    }
                  }}
                >
                  <Button
                    variant="text"
                    class={cn(
                      "h-full",
                      "hover:**:data-[ui-element='userLevel']:bg-(--themable-button-hover-text)",
                      { "opacity-(--nav-focus-opacity)": getFocus() },
                    )}
                    href="/account"
                    router-link
                    balloon={{ text: "account", position: "down" }}
                    dataset={{
                      "data-nav-item": "account",
                    }}
                  >
                    <User
                      user={snap()}
                      showAvatar={true}
                      iconsOnly={true}
                      hideNameOnSmallScreens={true}
                      level={getAnimatedLevel()}
                      showSpinner={getAccountButtonSpinner()}
                      showNotificationBubble={showFriendsNotificationBubble()}
                      fontClass="text-em-xs"
                    />
                  </Button>
                  <AccountMenu
                    showFriendsNotificationBubble={showFriendsNotificationBubble()}
                  />
                </div>
                <div class="relative">
                  <AccountXpBar />
                </div>
              </Anime>
            )}
          </Show>
        </AnimePresence>
      </Show>
    </nav>
  ) as HTMLElement;

  // accounts sign-in (VITE_FEATURE_ACCOUNTS, standalone builds). Not a JSX
  // slot: an off build would keep an empty insert, this `if` drops entirely
  if (__FEATURE_ACCOUNTS__ && isStandalone()) {
    insert(nav, () => <AccountsNavButton class={buttonClass()} />, null);
  }
  return nav;
}
