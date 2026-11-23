import { useAtomValue } from "@effect/atom-react";

import {
  actionRunPhaseAtom,
  isAnyActionWorkingAtom,
} from "#atoms/action-run.ts";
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
  const joinedRunKeys = actions
    .map((action) => action.runKey(subject))
    .join("\0");

  return useAtomValue(isAnyActionWorkingAtom(joinedRunKeys));
}
