import { isFlagEnabled } from "../../../../../multiplayer/feature-flags";
import {
  inRace,
  kidsFlow,
  onRaceResults,
} from "../../../../../multiplayer/store";
import { getGlarsesMode } from "../../../../../states/glarses-mode";
import { getLastResult } from "../../../../../states/test";

/** the client flag is on and this tab isn't in the kids flow */
export function resultCardsEnabled(): boolean {
  return isFlagEnabled("resultCards") && !kidsFlow();
}

/** a card can be made: enabled, a finished solo result, not Glarses mode */
export function resultCardAvailable(): boolean {
  return (
    resultCardsEnabled() &&
    getLastResult() !== null &&
    !inRace() &&
    !onRaceResults() &&
    !getGlarsesMode()
  );
}
