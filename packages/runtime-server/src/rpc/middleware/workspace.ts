import {
  WorkspaceActor,
  WorkspaceActorAuthorization,
  WorkspaceId,
} from "@recount/kernel";
import { WorkspaceRpcMiddleware } from "@recount/protocol/rpc/middleware";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect, Layer, Schema } from "effect";
import { HttpApiError } from "effect/http-api";

import { WorkspaceMemberResolver } from "#auth";

import { SessionAuthentication } from "./session-authentication.ts";

export const workspaceRpcMiddlewareLayer = Layer.effect(
  WorkspaceRpcMiddleware,
  Effect.gen(function* () {
    const sessionAuthentication = yield* SessionAuthentication;
    const workspaceMemberResolver = yield* WorkspaceMemberResolver;

    return WorkspaceRpcMiddleware.of(
      Effect.fn("WorkspaceRpcMiddleware.provideWorkspaceActor")(function* (
        effect,
        { headers }
      ) {
        const userActor = yield* sessionAuthentication.authenticate(headers);

        const workspaceId = yield* Schema.decodeUnknownEffect(WorkspaceId)(
          headers[workspaceIdHeader]
        ).pipe(
          // oxlint-disable-next-line anti-slop-effect/require-cause-when-narrowing -- Wire BadRequest responses intentionally omit schema parse internals.
          Effect.mapError(() => new HttpApiError.BadRequest())
        );

        const workspaceMember = yield* workspaceMemberResolver.resolve({
          userId: userActor.userId,
          workspaceId,
        });

        return yield* Effect.provideService(
          effect,
          WorkspaceActor,
          WorkspaceActor.of({
            ...workspaceMember,
            authorization: WorkspaceActorAuthorization.cases.Session.make({}),
            surface: "app",
          })
        );
      })
    );
  })
);
