import { Effect } from "effect";

import { userExecutionLayer } from "./user-execution-layer.ts";
import {
  workspaceExecutionLayer,
  workspaceUserExecutionLayer,
} from "./workspace-execution-layer.ts";

export { statelessCapabilitiesLayer } from "./workspace-execution-layer.ts";

// Fresh layer memoization keeps services from reusing an actor that another request captured.
export const withUserExecution = <A, E, R>(handler: Effect.Effect<A, E, R>) =>
  Effect.provide(handler, userExecutionLayer, { local: true });

export const withWorkspaceExecution = <A, E, R>(
  handler: Effect.Effect<A, E, R>
) => Effect.provide(handler, workspaceExecutionLayer, { local: true });

export const withWorkspaceUserExecution = <A, E, R>(
  handler: Effect.Effect<A, E, R>
) => Effect.provide(handler, workspaceUserExecutionLayer, { local: true });
