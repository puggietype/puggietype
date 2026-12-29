import { createResource, For, JSXElement, Show } from "solid-js";

import { statsCopy } from "../../stats/copy";
import { getPersonalBests, PersonalBest } from "../api";
import { callWithIdToken } from "../authed-call";
import { getAccountUser, getPersonalBestsVersion } from "../state";
import { accountsCopy } from "../strings";

/** read-only bests from the signed-in account, shown on /stats */
export function StatsAccountBests(): JSXElement {
  const signedIn = (): boolean => getAccountUser() !== null;
  const [list] = createResource(
    () => (signedIn() ? { version: getPersonalBestsVersion() } : false),
    async () => callWithIdToken(getPersonalBests),
  );
  const bests = (): PersonalBest[] => {
    const result = list();
    return result?.ok === true ? result.personalBests : [];
  };
  return (
    <Show when={signedIn() && bests().length > 0}>
      <section
        class="grid gap-2"
        aria-label={statsCopy.accountBests}
        data-testid="stats-account-bests"
      >
        <h3 class="text-sub">{statsCopy.accountBests}</h3>
        <ul class="flex flex-wrap gap-2">
          <For each={bests()}>
            {(pb) => (
              <li class="rounded-lg bg-sub-alt px-3 py-2 text-sm">
                {accountsCopy.personalBests.row(pb)}
              </li>
            )}
          </For>
        </ul>
      </section>
    </Show>
  );
}
