import { Atom } from "effect/reactivity";
import type { AsyncResult } from "effect/reactivity";

/**
 * Signals each return to Recount. A browser tab reports visibility. A desktop window that loses
 * focus to another app stays visible, so window focus also counts.
 */
const appFocusSignal = Atom.readable((get) => {
  let count = 0;

  // Tests read queries without a window, so nothing can get focus again.
  if (typeof window === "undefined") {
    return count;
  }

  const update = () => {
    if (document.visibilityState === "visible") {
      count += 1;
      get.setSelf(count);
    }
  };

  window.addEventListener("focus", update);
  document.addEventListener("visibilitychange", update);
  get.addFinalizer(() => {
    window.removeEventListener("focus", update);
    document.removeEventListener("visibilitychange", update);
  });

  return count;
});

/**
 * Reads again when a view mounts or Recount regains focus and the value is older than this,
 * so changes made on another device show up without a reload.
 */
const staleTime = "10 seconds";

export const withRevalidation = <
  A extends Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>,
>(
  query: A
) =>
  Atom.swr(query.pipe(Atom.setIdleTTL("30 seconds")), {
    staleTime,
    revalidateOnFocus: true,
    focusSignal: appFocusSignal,
  });
