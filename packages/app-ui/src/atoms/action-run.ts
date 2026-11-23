import { Effect, HashMap, Option } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

export type ActionRunPhase = "asking" | "working";

const actionRunsAtom = Atom.make(HashMap.empty<string, ActionRunPhase>()).pipe(
  Atom.keepAlive
);

export const actionRunPhaseAtom = Atom.family((runKey: string) =>
  Atom.make((get) => Option.getOrNull(HashMap.get(get(actionRunsAtom), runKey)))
);

const runKeySeparator = " ";

export const joinRunKeys = (runKeys: ReadonlyArray<string>) =>
  [...new Set(runKeys)].join(runKeySeparator);

export const isAnyActionWorkingAtom = Atom.family((joinedRunKeys: string) =>
  Atom.make((get) => {
    const runs = get(actionRunsAtom);

    return joinedRunKeys
      .split(runKeySeparator)
      .some((runKey) => Option.contains(HashMap.get(runs, runKey), "working"));
  })
);

export const allActionRunsAtom = Atom.make((get) => get(actionRunsAtom));

export interface ActionRunHandle {
  readonly setPhase: (phase: ActionRunPhase) => Effect.Effect<void>;
}

export const withActionRun = Effect.fnUntraced(function* <R>(
  runKey: string,
  use: (handle: ActionRunHandle) => Effect.Effect<void, never, R>
) {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  const setPhase = (phase: ActionRunPhase) =>
    Effect.sync(() => {
      atomRegistry.update(actionRunsAtom, HashMap.set(runKey, phase));
    });

  yield* Effect.acquireUseRelease(
    Effect.sync(() =>
      atomRegistry.modify(actionRunsAtom, (runs) => {
        if (HashMap.has(runs, runKey)) {
          return [false, runs];
        }

        return [true, HashMap.set(runs, runKey, "working")];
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
