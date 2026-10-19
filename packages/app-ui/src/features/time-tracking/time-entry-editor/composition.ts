import { Layer, Effect } from "effect";
import { Atom } from "effect/reactivity";
import { useMemo } from "react";

import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { AppRpcClient } from "#runtime/rpc-client.ts";

import { TimeEntryEditorActor } from "./time-entry-editor-actor.ts";
import {
  TimeEntryEditorOperations,
  timeEntryEditorOperationsLayer,
} from "./time-entry-editor-operations.ts";

// The existing atom runtime owns the RPC client and query invalidation service.
// Cache the stateless operations service, never a mutable write or editor actor.
const operationsAtom = Atom.family(
  (workspaceId: Parameters<typeof timeEntryEditorOperationsLayer>[0]) =>
    AppRpcClient.runtime.atom(
      TimeEntryEditorOperations.pipe(
        Effect.provide(timeEntryEditorOperationsLayer(workspaceId))
      )
    )
);

export function useTimeEntryEditorDependencies() {
  const service = useWorkspaceAtomSuspense(operationsAtom);

  const operations = useMemo(
    () => Layer.succeed(TimeEntryEditorOperations, service),
    [service]
  );

  return { operations };
}

export const timeEntryEditorLayer = (
  operations: Layer.Layer<TimeEntryEditorOperations>,
  onWriteFailure: (kind: "save" | "delete") => void
) => TimeEntryEditorActor.layer(onWriteFailure).pipe(Layer.provide(operations));
