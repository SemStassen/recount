import { UserActor, WorkspaceActor, WorkspaceId } from "@recount/kernel";
import { WorkspaceRpcMiddleware } from "@recount/protocol/rpc/middleware";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect, Layer } from "effect";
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
          const rawWorkspaceId = headers[workspaceIdHeader];

          if (rawWorkspaceId === undefined) {
            yield* Effect.logDebug("Workspace header missing", {
              header: workspaceIdHeader,
            });

            return yield* new HttpApiError.BadRequest();
          }

          const workspaceId = yield* WorkspaceId.makeEffect(
            rawWorkspaceId
          ).pipe(
            // oxlint-disable-next-line anti-slop-effect/require-cause-when-narrowing -- Wire BadRequest responses intentionally omit schema parse internals.
            Effect.mapError(() => new HttpApiError.BadRequest())
          );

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
