import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import type { AsyncResult, Atom } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/registry.ts";

import { appRuntime } from "./runtime.ts";

/** Waits until each query has a value, so the first render of the route reads them without suspending. */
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
      { concurrency: "unbounded", discard: true }
    )
  );
}
