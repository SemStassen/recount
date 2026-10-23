import { useAtomSet, useAtomSuspense, useAtomValue } from "@effect/atom-react";
import type { WorkspaceId } from "@recount/kernel";
import { getRouteApi } from "@tanstack/react-router";
import { Cause, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Atom } from "effect/reactivity";

/** Returns a stable atom for each workspace, usually through Atom.family. */
type WorkspaceAtom<A extends Atom.Atom<unknown>> = (
  workspaceId: WorkspaceId
) => A;

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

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

/**
 * Reads a query with Suspense. A failed refresh keeps the last value; only a failed first read
 * throws to the error boundary.
 */
export function useWorkspaceAtomSuspense<A, E>(
  atom: WorkspaceAtom<Atom.Atom<AsyncResult.AsyncResult<A, E>>>
): A {
  return useQuerySuspense(useScopedAtom(atom));
}

/** The same Suspense read for a query that belongs to the user rather than a Workspace. */
export function useQuerySuspense<A, E>(
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>
): A {
  const result = useAtomSuspense(atom, { includeFailure: true });

  if (AsyncResult.isSuccess(result)) {
    return result.value;
  }

  return Option.getOrThrowWith(AsyncResult.value(result), () =>
    Cause.squash(result.cause)
  );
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
