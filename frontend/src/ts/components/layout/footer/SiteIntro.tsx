import { JSXElement, Show } from "solid-js";

import { PageName } from "../../../pages/page";
import { getActivePage, getRenderedPage } from "../../../states/core";
import { getFocus } from "../../../states/test";
import { cn } from "../../../utils/cn";

/** The page the served intro was written for (data-page, default test). */
export function getIntroPage(): PageName {
  return (document.getElementById("siteIntro")?.dataset["page"] ??
    "test") as PageName;
}

/**
 * Adopts the crawlable intro from the served html (html/site-intro.html, or
 * the route's intro in race.html and leaderboards.html). App renders it
 * between the page and the footer; the test page fills the first screen
 * (App.tsx), so the intro starts below the fold and can't shift the test.
 * Shown only on the page it was written for (data-page, default the test
 * page), once that page rendered: a lazy page (race, leaderboards) is empty
 * for a moment, and an intro shown then would sit at the top and be pushed
 * down. Fades out with the footer while typing.
 */
export function SiteIntro(): JSXElement {
  const intro = document.getElementById("siteIntro");
  intro?.classList.remove("preload");
  const introPage = getIntroPage();

  return (
    <Show when={intro}>
      {(el) => (
        <div
          class={cn("transition-opacity", {
            hidden:
              getActivePage() !== introPage || getRenderedPage() !== introPage,
            "opacity-0": getFocus(),
          })}
          data-ui-element="siteIntro"
        >
          {el()}
        </div>
      )}
    </Show>
  );
}
