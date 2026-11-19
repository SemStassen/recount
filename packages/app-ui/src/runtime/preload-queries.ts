import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import type { AsyncResult, Atom } from "effect/reactivity";

import { appAtomRegistry } from "#atoms/app-atom-registry.ts";

export async function preloadQueries<E extends { readonly _tag: string }>(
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
