import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import type { AsyncResult, Atom } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";

import { appRuntime } from "./runtime.ts";

/** Waits until each query has a value, so the first render of the route reads them without suspending. */
// oxlint-disable-next-line anti-slop-effect/no-manual-tagged-type -- Generic constraint over any tagged query error.
export async function preloadQueries<E extends { readonly _tag: string }>(
  ...queries: ReadonlyArray<Atom.Atom<AsyncResult.AsyncResult<unknown, E>>>
): Promise<void> {
  await appRuntime.runPromise(
    Effect.forEach(
      queries,
      (query) =>
        AtomRegistry.getResult(appAtomRegistry, query, {
          suspendOnWaiting: true,
        }),
      { concurrency: 6, discard: true }
    )
  );
}
