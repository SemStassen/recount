import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import type { AsyncResult, Atom } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";

/** Waits until each query has a value, so the first render of the route reads them without suspending. */
export async function preloadQueries<E>(
  ...queries: ReadonlyArray<Atom.Atom<AsyncResult.AsyncResult<unknown, E>>>
): Promise<void> {
  await Effect.runPromise(
    Effect.forEach(
      queries,
      (query) =>
        AtomRegistry.getResult(appAtomRegistry, query).pipe(Effect.ignore),
      { concurrency: 6, discard: true }
    )
  );
}
