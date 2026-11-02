import { UserActor, WorkspaceActor, WorkspaceId } from "@recount/kernel";
import { WorkspaceRpcMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { WorkspaceActorResolver } from "@recount/runtime-server/auth";
import { Effect, Layer } from "effect";
import { HttpApiError } from "effect/http-api";

export const workspaceRpcMiddlewareLayer = Layer.effect(
  WorkspaceRpcMiddleware,
  Effect.gen(function* () {
    const workspaceActorResolver = yield* WorkspaceActorResolver;

    return WorkspaceRpcMiddleware.of(
      Effect.fn("WorkspaceRpcMiddleware.provideWorkspaceActor")(
        function* (effect, { headers }) {
          const userActor = yield* UserActor;
          const rawWorkspaceId = headers[workspaceIdHeader];

          if (rawWorkspaceId === undefined) {
            yield* Effect.logDebug("Workspace header missing", {
              header: workspaceIdHeader,
            });

            return yield* HttpApiError.BadRequest.make();
          }

          const workspaceId = yield* WorkspaceId.makeEffect(
            rawWorkspaceId
          ).pipe(Effect.mapError(() => HttpApiError.BadRequest.make()));

          const resolvedWorkspaceActor = yield* workspaceActorResolver.resolve({
            userId: userActor.userId,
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
            Effect.fail(HttpApiError.Forbidden.make()),
        })
      )
    );
  })
);
