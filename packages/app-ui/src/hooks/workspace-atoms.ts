import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react";
import type { WorkspaceId } from "@recount/kernel";
import { getRouteApi } from "@tanstack/react-router";
import { Array, Option } from "effect";
import type { AsyncResult, Atom } from "effect/reactivity";

import { listWorkspacesQuery } from "#atoms/workspaces.ts";
import type { WorkspaceView } from "#atoms/workspaces.ts";

import { useQuerySuspense } from "./use-query-suspense.ts";

/** Returns a stable atom for each workspace, usually through Atom.family. */
type WorkspaceAtom<A extends Atom.Atom<unknown>> = (
  workspaceId: WorkspaceId
) => A;

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

/** The open Workspace, read from the live Workspace list so edits show up without navigation. */
export function useWorkspace(): WorkspaceView {
  const workspaceId = workspaceRoute.useRouteContext({
    select: (context) => context.workspaceId,
  });

  const workspaces = useQuerySuspense(listWorkspacesQuery);

  return Array.findFirst(workspaces, ({ id }) => id === workspaceId).pipe(
    Option.getOrThrow
  );
}

function useScopedAtom<A extends Atom.Atom<unknown>>(
  atom: WorkspaceAtom<A>
): A {
  const workspaceId = workspaceRoute.useRouteContext({
    select: (context) => context.workspaceId,
  });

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
