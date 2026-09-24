import { useAtomSet, useAtomSuspense, useAtomValue } from "@effect/atom-react";
import type { WorkspaceId } from "@recount/kernel";
import { identity } from "effect/Function";
import type { AsyncResult, Atom } from "effect/unstable/reactivity";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";

/** Returns a stable atom for each workspace, usually through Atom.family. */
type WorkspaceAtom<A extends Atom.Atom<unknown>> = (
  workspaceId: WorkspaceId
) => A;

const WorkspaceContext = createContext<WorkspaceId | null>(null);

export function WorkspaceProvider({
  workspaceId,
  children,
}: {
  readonly workspaceId: WorkspaceId;
  readonly children: ReactNode;
}) {
  return <WorkspaceContext value={workspaceId}>{children}</WorkspaceContext>;
}

function useWorkspaceId(): WorkspaceId {
  const workspaceId = useContext(WorkspaceContext);

  if (workspaceId === null) {
    throw new Error("Workspace atoms require a WorkspaceProvider.");
  }

  return workspaceId;
}

export function useWorkspaceAtom<A extends Atom.Atom<unknown>>(
  atom: WorkspaceAtom<A>
): A {
  return atom(useWorkspaceId());
}

export function useWorkspaceAtomValue<A>(atom: WorkspaceAtom<Atom.Atom<A>>): A;
export function useWorkspaceAtomValue<A, B>(
  atom: WorkspaceAtom<Atom.Atom<A>>,
  select: (value: A) => B
): B;
export function useWorkspaceAtomValue<A, B>(
  atom: WorkspaceAtom<Atom.Atom<A>>,
  select?: (value: A) => B
) {
  return useAtomValue<A, A | B>(useWorkspaceAtom(atom), select ?? identity<A>);
}

/** Reads a query with Suspense, keeping successful values visible during refresh. */
export function useWorkspaceAtomSuspense<A, E>(
  atom: WorkspaceAtom<Atom.Atom<AsyncResult.AsyncResult<A, E>>>
): A {
  return useAtomSuspense(useWorkspaceAtom(atom)).value;
}

export function useWorkspaceAtomSet<
  R,
  W,
  Mode extends "value" | "promise" | "promiseExit" = never,
>(
  atom: WorkspaceAtom<Atom.Writable<R, W>>,
  options?: Parameters<typeof useAtomSet<R, W, Mode>>[1]
): ReturnType<typeof useAtomSet<R, W, Mode>> {
  return useAtomSet(useWorkspaceAtom(atom), options);
}
