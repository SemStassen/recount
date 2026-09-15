import { SessionActor, WorkspaceActor, WorkspaceId } from "@recount/kernel";
import { WorkspaceRpcMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { WORKSPACE_ID_HEADER } from "@recount/protocol/workspace";
import { WorkspaceActorResolver } from "@recount/runtime-server/auth";
import { Effect, Layer } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

export const WorkspaceRpcMiddlewareLayer = Layer.effect(
  WorkspaceRpcMiddleware,
  Effect.gen(function* () {
    const resolver = yield* WorkspaceActorResolver;

    return WorkspaceRpcMiddleware.of(
      Effect.fn("WorkspaceRpcMiddleware.provideWorkspaceActor")(
        function* (effect, { headers }) {
          const session = yield* SessionActor;
          const rawWorkspaceId = headers[WORKSPACE_ID_HEADER];

          if (rawWorkspaceId === undefined) {
            yield* Effect.logDebug("Workspace header missing", {
              header: WORKSPACE_ID_HEADER,
            });

            return yield* Effect.fail(new HttpApiError.BadRequest());
          }

          const workspaceId = yield* WorkspaceId.makeEffect(
            rawWorkspaceId
          ).pipe(Effect.mapError(() => new HttpApiError.BadRequest()));

          const resolvedWorkspaceActor = yield* resolver.resolve({
            userId: session.userId,
            workspaceId,
          });

          return yield* effect.pipe(
            Effect.provideService(
              WorkspaceActor,
              WorkspaceActor.of(resolvedWorkspaceActor)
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
