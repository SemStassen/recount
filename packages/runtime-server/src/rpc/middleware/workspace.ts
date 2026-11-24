import {
  UserActor,
  WorkspaceAccessDeniedError,
  WorkspaceActor,
  WorkspaceId,
} from "@recount/kernel";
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
      Effect.fn("WorkspaceRpcMiddleware.provideWorkspaceActor")(function* (
        effect,
        { headers }
      ) {
        const userActor = yield* UserActor;

        const workspaceId = yield* Schema.decodeUnknownEffect(WorkspaceId)(
          headers[workspaceIdHeader]
        ).pipe(Effect.mapError(() => new HttpApiError.BadRequest()));

        const resolvedWorkspaceActor = yield* workspaceActorResolver
          .resolve({
            userId: userActor.userId,
            workspaceId,
          })
          .pipe(Effect.mapError(() => new HttpApiError.Forbidden()));

        return yield* effect.pipe(
          Effect.provideService(
            WorkspaceActor,
            WorkspaceActor.of(resolvedWorkspaceActor)
          ),
          Effect.catchDefect((defect) =>
            Schema.is(WorkspaceAccessDeniedError)(defect)
              ? Effect.fail(new HttpApiError.Forbidden())
              : Effect.die(defect)
          )
        );
      })
    );
  })
);
