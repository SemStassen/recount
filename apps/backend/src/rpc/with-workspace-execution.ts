import { WorkspaceExecutionLayer } from "@recount/runtime-server/workspace-execution-layer";
import { Effect } from "effect";

/** Binds workspace services per invocation, leaving other dependencies to the caller. */
export const withWorkspaceExecution =
  <Payload, A, E, R>(handler: (payload: Payload) => Effect.Effect<A, E, R>) =>
  (payload: Payload) =>
    handler(payload).pipe(
      Effect.provide(WorkspaceExecutionLayer, { local: true })
    );
