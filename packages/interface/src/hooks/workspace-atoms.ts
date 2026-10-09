import {
  useAtom,
  useAtomSet,
  useAtomSuspense,
  useAtomValue,
} from "@effect/atom-react";
import type { WorkspaceId } from "@recount/kernel";
import { getRouteApi } from "@tanstack/react-router";
import type { AsyncResult, Atom } from "effect/reactivity";

/** Returns a stable atom for each workspace, usually through Atom.family. */
type WorkspaceAtom<A extends Atom.Atom<unknown>> = (
  workspaceId: WorkspaceId
) => A;

const workspaceRoute = getRouteApi("/_app/_ready/$workspaceSlug");

function useScopedAtom<A extends Atom.Atom<unknown>>(
  atom: WorkspaceAtom<A>
): A {
  const workspaceId = workspaceRoute.useRouteContext({
    select: ({ workspace }) => workspace.id,
  });

  return atom(workspaceId);
}

export function useWorkspaceAtomValue<A>(atom: WorkspaceAtom<Atom.Atom<A>>): A {
  return useAtomValue(useScopedAtom(atom));
}

/** Reads a query with Suspense, keeping successful values visible during refresh. */
export function useWorkspaceAtomSuspense<A, E>(
  atom: WorkspaceAtom<Atom.Atom<AsyncResult.AsyncResult<A, E>>>
): A {
  return useAtomSuspense(useScopedAtom(atom)).value;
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
