import { statsCopy } from "../../../stats/copy";
import { resetStats } from "../../../stats/storage";
import { showSimpleModal } from "../../../states/simple-modal";

/** confirm, clear the stats key, then `onReset` once the modal has closed */
export function showResetStatsModal(onReset: () => void): void {
  showSimpleModal({
    title: statsCopy.reset.title,
    text: statsCopy.reset.text,
    buttonText: statsCopy.reset.confirm,
    buttonAlwaysEnabled: true,
    execFn: async () => {
      resetStats();
      return {
        status: "success",
        message: statsCopy.reset.done,
        // after the modal's own focus restore
        afterHide: () => setTimeout(onReset, 0),
      };
    },
  });
}
