import { workspaceExecutionLayer } from "@recount/runtime-server/workspace-execution-layer";
import { Effect } from "effect";

/** Binds workspace services per invocation, leaving other dependencies to the caller. */
export const withWorkspaceExecution = <A, E, R>(
  handler: Effect.Effect<A, E, R>
) =>
  // Fresh layer memoization prevents reusing services that captured another request's actor.
  Effect.provide(handler, workspaceExecutionLayer, { local: true });
