import {
  ActorVia,
  UserActor,
  WorkspaceActor,
  WorkspaceId,
} from "@recount/kernel";
import {
  DesktopVersion,
  desktopVersionHeader,
} from "@recount/protocol/rpc/desktop-version";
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
        ).pipe(
          // oxlint-disable-next-line anti-slop-effect/require-cause-when-narrowing -- Wire BadRequest responses intentionally omit schema parse internals.
          Effect.mapError(() => new HttpApiError.BadRequest())
        );

        // The HTTP middleware already refused a malformed or outdated build.
        const desktopVersion = yield* Schema.decodeEffect(
          Schema.UndefinedOr(DesktopVersion)
        )(headers[desktopVersionHeader]).pipe(
          // oxlint-disable-next-line anti-slop-effect/require-cause-when-narrowing -- Wire BadRequest responses intentionally omit schema parse internals.
          Effect.mapError(() => new HttpApiError.BadRequest())
        );

        const resolvedWorkspaceActor = yield* workspaceActorResolver.resolve({
          userId: userActor.userId,
          workspaceId,
        });

        return yield* Effect.provideService(
          effect,
          WorkspaceActor,
          WorkspaceActor.of({
            ...resolvedWorkspaceActor,
            via: ActorVia.cases.Session.make({
              sessionId: userActor.sessionId,
              desktopVersion: desktopVersion ?? null,
            }),
          })
        );
      })
    );
  })
);
