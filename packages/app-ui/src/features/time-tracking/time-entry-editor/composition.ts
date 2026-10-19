import { useAtomSuspense } from "@effect/atom-react";
import { Effect, Layer } from "effect";
import type { Reactivity } from "effect/reactivity";
import { useMemo } from "react";

import { useWorkspaceId } from "#hooks/workspace-atoms.ts";
import { AppRpcClient } from "#runtime/rpc-client.ts";

import { TimeEntryEditorActor } from "./time-entry-editor-actor.ts";
import type { TimeEntryEditorOperations } from "./time-entry-editor-operations.ts";
import { timeEntryEditorOperationsLayer } from "./time-entry-editor-operations.ts";

// Borrow the mounted app's RPC and reactivity services. Writes invalidate the
// same query registry as existing mutation atoms, without sharing mutable writes.
const servicesAtom = AppRpcClient.runtime.atom(
  Effect.context<AppRpcClient | Reactivity.Reactivity>()
);

export function useTimeEntryEditorDependencies() {
  const workspaceId = useWorkspaceId();
  const services = useAtomSuspense(servicesAtom).value;

  const operations = useMemo(
    () =>
      timeEntryEditorOperationsLayer(workspaceId).pipe(
        Layer.provide(Layer.succeedContext(services))
      ),
    [workspaceId, services]
  );

  return { operations };
}

export const timeEntryEditorLayer = (
  operations: Layer.Layer<TimeEntryEditorOperations>,
  onWriteFailure: (kind: "save" | "delete") => void
) => TimeEntryEditorActor.layer(onWriteFailure).pipe(Layer.provide(operations));
