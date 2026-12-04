import { statsCopy } from "../../../stats/copy";
import { resetStats } from "../../../stats/storage";
import { showSimpleModal } from "../../../states/simple-modal";

/**
 * Runs `fn` once the dialog has fully closed: closing restores focus to the
 * reset button, so focusing anything earlier would be undone.
 */
function afterDialogClose(fn: () => void): void {
  const dialog = document.querySelector<HTMLDialogElement>("#SimpleModalModal");
  if (dialog?.open !== true) {
    fn();
    return;
  }
  dialog.addEventListener("close", () => fn(), { once: true });
}

/** confirm, clear the stats key, then `onReset` (data) and `onClosed` (focus) */
export function showResetStatsModal(
  onReset: () => void,
  onClosed: () => void,
): void {
  showSimpleModal({
    title: statsCopy.reset.title,
    text: statsCopy.reset.text,
    buttonText: statsCopy.reset.confirm,
    buttonAlwaysEnabled: true,
    execFn: async () => {
      resetStats();
      onReset();
      return {
        status: "success",
        message: statsCopy.reset.done,
        afterHide: () => afterDialogClose(onClosed),
      };
    },
  });
}
