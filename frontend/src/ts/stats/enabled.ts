import { isFlagEnabled } from "../multiplayer/feature-flags";
import { kidsFlow } from "../multiplayer/store";

/** personalStats flag on and this tab isn't in the kids flow */
export function statsEnabled(): boolean {
  return isFlagEnabled("personalStats") && !kidsFlow();
}
