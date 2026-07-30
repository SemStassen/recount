import { WorkspaceId } from "@recount/kernel";
import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  WORKSPACE_ID_HEADER,
} from "@recount/rpc/v1";
import {
  SessionContext,
  WorkspaceContext,
  WorkspaceContextResolver,
} from "@recount/runtime-server";
import { Effect, Layer, Schema } from "effect";
import { RpcMiddleware } from "effect/unstable/rpc";

export class WorkspaceRpcMiddleware extends RpcMiddleware.Service<
  WorkspaceRpcMiddleware,
  {
    provides: WorkspaceContext;
    requires: SessionContext;
  }
>()("@recount/backend/rpc/WorkspaceRpcMiddleware", {
  error: Schema.Union([BadRequestError, ForbiddenError, InternalServerError]),
}) {
  static readonly layer = Layer.effect(
    WorkspaceRpcMiddleware,
    Effect.gen(function* () {
      const resolver = yield* WorkspaceContextResolver;

      return WorkspaceRpcMiddleware.of(
        Effect.fn("WorkspaceRpcMiddleware.provideWorkspaceContext")(
          function* (effect, { headers }) {
            const session = yield* SessionContext;
            const rawWorkspaceId = headers[WORKSPACE_ID_HEADER];
            if (rawWorkspaceId === undefined) {
              return yield* Effect.fail(new BadRequestError());
            }

            const workspaceId = yield* WorkspaceId.makeEffect(rawWorkspaceId);
            const workspace = yield* resolver.resolve({
              userId: session.user.id,
              workspaceId,
            });

            return yield* effect.pipe(
              Effect.provideService(
                WorkspaceContext,
                WorkspaceContext.of(workspace)
              )
            );
          },
          Effect.catchTags({
            SchemaError: () => Effect.fail(new BadRequestError()),
            "runtime-server/WorkspaceAccessDeniedError": (error) =>
              Effect.fail(
                new ForbiddenError({
                  workspaceId: error.workspaceId,
                })
              ),
            "repository/Unexpected": () =>
              Effect.fail(new InternalServerError()),
          })
        )
      );
    })
  );
}
