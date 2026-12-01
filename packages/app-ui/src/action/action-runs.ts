import { Effect, HashMap, Option } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

type ActionRunPhase = "confirming" | "pending";

const actionRunsAtom = Atom.make(HashMap.empty<string, ActionRunPhase>()).pipe(
  Atom.keepAlive
);

const actionRunPhaseAtom = Atom.family((runKey: string) =>
  Atom.make((get) => Option.getOrNull(HashMap.get(get(actionRunsAtom), runKey)))
);

export const isActionPendingAtom = Atom.family((runKey: string) =>
  Atom.make((get) => get(actionRunPhaseAtom(runKey)) === "pending")
);

const isAnyActionPendingByJoinedKeysAtom = Atom.family(
  (joinedRunKeys: string) => {
    const keys = joinedRunKeys === "" ? [] : joinedRunKeys.split("\0");

    return Atom.make((get) =>
      keys.some((key) => get(actionRunPhaseAtom(key)) === "pending")
    );
  }
);

export const isAnyActionPendingAtom = (runKeys: ReadonlyArray<string>) =>
  isAnyActionPendingByJoinedKeysAtom(runKeys.join("\0"));

export const pendingActionKeysAtom = Atom.make(
  (get) =>
    new Set(
      HashMap.keys(
        HashMap.filter(get(actionRunsAtom), (phase) => phase === "pending")
      )
    )
);

interface ActionRunHandle {
  readonly setPhase: (phase: ActionRunPhase) => Effect.Effect<void>;
}

export const withActionRun = Effect.fnUntraced(function* <R>(
  runKey: string,
  use: (handle: ActionRunHandle) => Effect.Effect<void, never, R>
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

      return use({ setPhase });
    },
    (isStarted) =>
      Effect.sync(() => {
        if (isStarted) {
          atomRegistry.update(actionRunsAtom, HashMap.remove(runKey));
        }
      })
  );
});
