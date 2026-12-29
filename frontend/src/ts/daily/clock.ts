import { Accessor, createSignal, onCleanup, onMount } from "solid-js";

/** a Date.now() signal that ticks while the calling component is mounted */
export function createNow(intervalMs = 30_000): Accessor<number> {
  const [now, setNow] = createSignal(Date.now());
  onMount(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    onCleanup(() => clearInterval(id));
  });
  return now;
}
