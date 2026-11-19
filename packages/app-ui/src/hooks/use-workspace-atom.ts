import {
  RegistryContext,
  useAtom,
  useAtomSet,
  useAtomValue,
} from "@effect/atom-react";
import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import type { AsyncResult, Atom } from "effect/reactivity";
import { useContext } from "react";

import { useQuerySuspense } from "./use-query-suspense.ts";
import { useWorkspaceId } from "./use-workspace-id.ts";

/** Returns a stable atom for each workspace, usually through Atom.family. */
type WorkspaceAtom<A extends Atom.Atom<unknown>> = (
  workspaceId: WorkspaceId
) => A;

function useScopedAtom<A extends Atom.Atom<unknown>>(
  atom: WorkspaceAtom<A>
): A {
  const workspaceId = useWorkspaceId();

  return atom(workspaceId);
}

export function useWorkspaceAtomValue<A>(atom: WorkspaceAtom<Atom.Atom<A>>): A {
  return useAtomValue(useScopedAtom(atom));
}

export function useWorkspaceAtomSuspense<A, E>(
  atom: WorkspaceAtom<Atom.Atom<AsyncResult.AsyncResult<A, E>>>
): A {
  return useQuerySuspense(useScopedAtom(atom));
}

export function useWorkspaceQuerySettled<A, E>(
  atom: WorkspaceAtom<Atom.Atom<AsyncResult.AsyncResult<A, E>>>
): () => Promise<void> {
  const registry = useContext(RegistryContext);
  const query = useScopedAtom(atom);

  return async () => {
    await Effect.runPromise(
      AtomRegistry.getResult(registry, query, { suspendOnWaiting: true }).pipe(
        Effect.ignore
      )
    );
  };
}

export function useWorkspaceAtomSet<
  R,
  W,
  Mode extends "value" | "promise" | "promiseExit" = never,
>(
  atom: WorkspaceAtom<Atom.Writable<R, W>>,
  options?: Parameters<typeof useAtomSet<R, W, Mode>>[1]
): ReturnType<typeof useAtomSet<R, W, Mode>> {
  return useAtomSet(useScopedAtom(atom), options);
}

export function useWorkspaceAtom<
  R,
  W,
  const Mode extends "value" | "promise" | "promiseExit" = never,
>(
  atom: WorkspaceAtom<Atom.Writable<R, W>>,
  options?: Parameters<typeof useAtom<R, W, Mode>>[1]
): ReturnType<typeof useAtom<R, W, Mode>> {
  return useAtom(useScopedAtom(atom), options);
}
