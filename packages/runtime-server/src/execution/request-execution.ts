import type { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { userExecutionLayer } from "./user-execution-layer.ts";
import { workspaceExecutionLayer } from "./workspace-execution-layer.ts";

export { statelessCapabilitiesLayer } from "./workspace-execution-layer.ts";

// Fresh layer memoization keeps services from reusing an actor that another request captured.
export const withUserExecution = <A, E, R>(handler: Effect.Effect<A, E, R>) =>
  Effect.provide(handler, userExecutionLayer, { local: true });

export const withWorkspaceExecution = <A, E, R>(
  handler: Effect.Effect<A, E, R>
) => Effect.provide(handler, workspaceExecutionLayer, { local: true });

export const makeWorkspaceExecution = Effect.gen(function* () {
  const infrastructure =
    yield* Effect.context<
      Exclude<Layer.Services<typeof workspaceExecutionLayer>, WorkspaceActor>
    >();

  const requestInfrastructureLayer = Layer.effectContext(
    Effect.context<WorkspaceActor>().pipe(
      Effect.map((requestContext) =>
        Context.merge(infrastructure, requestContext)
      )
    )
  );

  const executionLayer = workspaceExecutionLayer.pipe(
    Layer.provide(requestInfrastructureLayer)
  );

  return <A, E, R>(handler: Effect.Effect<A, E, R>) =>
    Effect.provide(handler, executionLayer, { local: true });
});
