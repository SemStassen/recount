import { Authorization } from "@recount/authorization";
import { Database } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import { WorkspaceContext } from "@recount/protocol";
import { WorkspaceExecutionRpcMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { WorkspaceRequestLayer } from "@recount/runtime-server";
import { Effect, Layer } from "effect";

export const WorkspaceExecutionRpcMiddlewareLayer = Layer.effect(
  WorkspaceExecutionRpcMiddleware,
  Effect.gen(function* () {
    const authorization = yield* Authorization;
    const database = yield* Database;

    const infrastructureLayer = Layer.mergeAll(
      Layer.succeed(Authorization, authorization),
      Layer.succeed(Database, database)
    );

    return WorkspaceExecutionRpcMiddleware.of(
      Effect.fn("WorkspaceExecutionRpcMiddleware.provideWorkspaceExecution")(
        function* (effect) {
          const workspace = yield* WorkspaceContext;

          const workspaceActor = WorkspaceActor.of({
            workspaceId: workspace.workspace.id,
            workspaceMemberId: workspace.workspaceMember.id,
            role: workspace.workspaceMember.role,
          });

          const requestLayer = WorkspaceRequestLayer(workspaceActor).pipe(
            Layer.provide(infrastructureLayer)
          );

          return yield* effect.pipe(
            Effect.provide(requestLayer, { local: true })
          );
        }
      )
    );
  })
);
