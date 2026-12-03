import { Effect, HashSet } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

const pendingActionRunKeysAtom = Atom.make(HashSet.empty<string>()).pipe(
  Atom.keepAlive
);

export const isActionPendingAtom = Atom.family((runKey: string) =>
  Atom.make((get) => HashSet.has(get(pendingActionRunKeysAtom), runKey))
);

export const isAnyActionPendingAtom = Atom.family(
  (runKeys: ReadonlyArray<string>) =>
    Atom.make((get) => {
      const pendingRunKeys = get(pendingActionRunKeysAtom);

      return runKeys.some((runKey) => HashSet.has(pendingRunKeys, runKey));
    })
);

export const isActionPending = (runKey: string) =>
  AtomRegistry.AtomRegistry.pipe(
    Effect.map((atomRegistry) => atomRegistry.get(isActionPendingAtom(runKey)))
  );

export const withActionRun = Effect.fnUntraced(function* <A, E, R>(
  runKey: string,
  run: Effect.Effect<A, E, R>
) {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  yield* Effect.acquireUseRelease(
    Effect.sync(() =>
      atomRegistry.modify(pendingActionRunKeysAtom, (runKeys) => [
        !HashSet.has(runKeys, runKey),
        HashSet.add(runKeys, runKey),
      ])
    ),
    (isStarted) => (isStarted ? Effect.asVoid(run) : Effect.void),
    (isStarted) =>
      Effect.sync(() => {
        if (isStarted) {
          atomRegistry.update(pendingActionRunKeysAtom, HashSet.remove(runKey));
        }
      })
  );
});
