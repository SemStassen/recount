import { Effect, HashMap, Option } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

type ActionRunPhase = "confirming" | "pending";

const actionRunsAtom = Atom.make(HashMap.empty<string, ActionRunPhase>()).pipe(
  Atom.keepAlive
);

export const isActionPendingAtom = Atom.family((runKey: string) =>
  Atom.make(
    (get) =>
      Option.getOrNull(HashMap.get(get(actionRunsAtom), runKey)) === "pending"
  )
);

export const isAnyActionPendingAtom = Atom.family(
  (runKeys: ReadonlyArray<string>) =>
    Atom.make((get) => {
      const runs = get(actionRunsAtom);

      return runKeys.some(
        (key) => Option.getOrNull(HashMap.get(runs, key)) === "pending"
      );
    })
);

interface ActionRunHandle {
  readonly setPhase: (phase: ActionRunPhase) => Effect.Effect<void>;
}

export const withActionRun = Effect.fnUntraced(function* <E, R>(
  runKey: string,
  body: (handle: ActionRunHandle) => Effect.Effect<void, E, R>
) {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  const setPhase = (phase: ActionRunPhase) =>
    Effect.sync(() => {
      atomRegistry.update(
        actionRunsAtom,
        HashMap.modify(runKey, () => phase)
      );
    });

  yield* Effect.acquireUseRelease(
    Effect.sync(() =>
      atomRegistry.modify(actionRunsAtom, (runs) => {
        if (HashMap.has(runs, runKey)) {
          return [false, runs];
        }

        return [true, HashMap.set(runs, runKey, "pending")];
      })
    ),
    (isStarted) => {
      if (!isStarted) {
        return Effect.void;
      }

      return body({ setPhase });
    },
    (isStarted) =>
      Effect.sync(() => {
        if (isStarted) {
          atomRegistry.update(actionRunsAtom, HashMap.remove(runKey));
        }
      })
  );
});
