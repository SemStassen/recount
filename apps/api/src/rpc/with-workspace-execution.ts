import { workspaceExecutionLayer } from "@recount/runtime-server/workspace-execution-layer";
import { Effect } from "effect";

/** Binds workspace services per invocation, leaving other dependencies to the caller. */
export const withWorkspaceExecution =
  <Payload, A, E, R>(handler: (payload: Payload) => Effect.Effect<A, E, R>) =>
  (payload: Payload) =>
    handler(payload).pipe(
      // Fresh layer memoization prevents reusing services that captured another request's actor.
      Effect.provide(workspaceExecutionLayer, { local: true })
    );
