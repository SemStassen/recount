import { WorkspaceExecutionLayer } from "@recount/runtime-server/workspace-execution-layer";
import type { WorkspaceExecutionServices } from "@recount/runtime-server/workspace-execution-layer";
import { Effect } from "effect";

/** Provides the trusted actor-scoped graph to one workspace RPC invocation. */
export const withWorkspaceExecution =
  <Payload, A, E>(
    handler: (
      payload: Payload
    ) => Effect.Effect<A, E, WorkspaceExecutionServices>
  ) =>
  (payload: Payload) =>
    handler(payload).pipe(
      Effect.provide(WorkspaceExecutionLayer, { local: true })
    );
