import {
  UserActor,
  WorkspaceActor,
  WorkspaceActorAuthorization,
  WorkspaceId,
} from "@recount/kernel";
import {
  SessionRpcMiddleware,
  WorkspaceRpcMiddleware,
} from "@recount/protocol/rpc/middleware";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect, Layer, Schema } from "effect";
import { HttpApiError } from "effect/http-api";

import { WorkspaceMemberResolver } from "#auth";

import { SessionAuthentication } from "./session-authentication.ts";

const sessionRpcMiddlewareLayer = Layer.effect(
  SessionRpcMiddleware,
  Effect.gen(function* () {
    const sessionAuthentication = yield* SessionAuthentication;

    return SessionRpcMiddleware.of(
      Effect.fn("SessionRpcMiddleware.provideUserActor")(function* (
        effect,
        { headers }
      ) {
        const userActor = yield* sessionAuthentication.authenticate(headers);

        return yield* effect.pipe(Effect.provideService(UserActor, userActor));
      })
    );
  })
);

const workspaceRpcMiddlewareLayer = Layer.effect(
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

/** The authentication of the `app` door: a session cookie or a desktop bearer token, and the Workspace from the request header. */
export const appDoorRpcMiddlewareLayer = Layer.merge(
  sessionRpcMiddlewareLayer,
  workspaceRpcMiddlewareLayer
);
