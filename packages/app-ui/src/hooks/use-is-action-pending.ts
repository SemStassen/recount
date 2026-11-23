import { useAtomValue } from "@effect/atom-react";

import { actionRunPhaseAtom, workingRunKeysAtom } from "#atoms/action-run.ts";
import type { Action } from "#lib/action.ts";

export function useIsActionPending<Subject>(
  action: Action<Subject>,
  subject: Subject
): boolean {
  return useAtomValue(actionRunPhaseAtom(action.runKey(subject))) === "working";
}

export function useIsAnyActionPending<Subject>(
  actions: ReadonlyArray<Action<Subject>>,
  subject: Subject
): boolean {
  const workingRunKeys = useAtomValue(workingRunKeysAtom);

  return actions.some((action) => workingRunKeys.has(action.runKey(subject)));
}
