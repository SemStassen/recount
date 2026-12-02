import { RegistryContext, useAtomValue } from "@effect/atom-react";
import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import type { AsyncResult, Atom } from "effect/reactivity";
import { useContext } from "react";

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

export function useWorkspaceQuerySettled<A, E>(
  atom: WorkspaceAtom<Atom.Atom<AsyncResult.AsyncResult<A, E>>>
): () => Promise<void> {
  const registry = useContext(RegistryContext);
  const query = useWorkspaceAtom(atom);

  return async () => {
    await Effect.runPromise(
      AtomRegistry.getResult(registry, query, { suspendOnWaiting: true }).pipe(
        Effect.ignore
      )
    );
  };
}
