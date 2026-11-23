import { UserActor, WorkspaceActor, WorkspaceId } from "@recount/kernel";
import { WorkspaceRpcMiddleware } from "@recount/protocol/rpc/middleware";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect, Layer, Schema } from "effect";
import { HttpApiError } from "effect/http-api";

import { WorkspaceActorResolver } from "#auth";

export const workspaceRpcMiddlewareLayer = Layer.effect(
  WorkspaceRpcMiddleware,
  Effect.gen(function* () {
    const workspaceActorResolver = yield* WorkspaceActorResolver;

    return WorkspaceRpcMiddleware.of(
      Effect.fn("WorkspaceRpcMiddleware.provideWorkspaceActor")(
        function* (effect, { headers }) {
          const userActor = yield* UserActor;

          // Our client always sends a valid header, so a missing or malformed one gets the same answer as a foreign Workspace.
          const workspaceId = yield* Schema.decodeUnknownEffect(WorkspaceId)(
            headers[workspaceIdHeader]
          ).pipe(Effect.mapError(() => new HttpApiError.Forbidden()));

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
            Effect.fail(new HttpApiError.Forbidden()),
        })
      )
    );
  })
);
