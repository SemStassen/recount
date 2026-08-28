import { WorkspaceId } from "@recount/kernel";
import { SessionContext, WorkspaceContext } from "@recount/protocol";
import {
  WORKSPACE_ID_HEADER,
  WorkspaceRpcMiddleware,
} from "@recount/protocol/rpc/v1/middleware";
import { WorkspaceContextResolver } from "@recount/runtime-server";
import { Effect, Layer } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

export const WorkspaceRpcMiddlewareLayer = Layer.effect(
  WorkspaceRpcMiddleware,
  Effect.gen(function* () {
    const resolver = yield* WorkspaceContextResolver;

    return WorkspaceRpcMiddleware.of(
      Effect.fn("WorkspaceRpcMiddleware.provideWorkspaceContext")(
        function* (effect, { headers }) {
          const session = yield* SessionContext;
          const rawWorkspaceId = headers[WORKSPACE_ID_HEADER];

          if (rawWorkspaceId === undefined) {
            return yield* Effect.fail(new HttpApiError.BadRequest());
          }

          const workspaceId = yield* WorkspaceId.makeEffect(
            rawWorkspaceId
          ).pipe(Effect.mapError(() => new HttpApiError.BadRequest()));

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
          "runtime-server/WorkspaceAccessDeniedError": () =>
            Effect.fail(new HttpApiError.Forbidden()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    );
  })
);
