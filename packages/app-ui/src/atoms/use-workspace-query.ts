import { useAtomValue } from "@effect/atom-react";
import type { WorkspaceId } from "@recount/kernel";
import type { AsyncResult, Atom } from "effect/reactivity";

import { useWorkspaceId } from "#hooks/use-workspace-id.ts";

import { useQuerySuspense } from "./use-query-suspense.ts";

/** Returns a stable atom for each workspace, usually through Atom.family. */
type WorkspaceAtom<A extends Atom.Atom<unknown>> = (
  workspaceId: WorkspaceId
) => A;

function useWorkspaceAtom<A extends Atom.Atom<unknown>>(
  atom: WorkspaceAtom<A>
): A {
  const workspaceId = useWorkspaceId();

  return atom(workspaceId);
}

export function useWorkspaceQueryValue<A>(
  atom: WorkspaceAtom<Atom.Atom<A>>
): A {
  return useAtomValue(useWorkspaceAtom(atom));
}

export function useWorkspaceQuerySuspense<A, E>(
  atom: WorkspaceAtom<Atom.Atom<AsyncResult.AsyncResult<A, E>>>
): A {
  return useQuerySuspense(useWorkspaceAtom(atom));
}
