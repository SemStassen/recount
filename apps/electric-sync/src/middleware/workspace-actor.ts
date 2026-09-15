import { BetterAuth } from "@recount/auth";
import { UserId, WorkspaceActor, WorkspaceId } from "@recount/kernel";
import { WORKSPACE_ID_HEADER } from "@recount/protocol/workspace";
import { WorkspaceActorResolver } from "@recount/runtime-server/auth";
import { Effect } from "effect";
import { HttpRouter, HttpServerRequest } from "effect/unstable/http";
import { HttpApiError } from "effect/unstable/httpapi";

export const WorkspaceActorHttpMiddleware = HttpRouter.middleware<{
  provides: WorkspaceActor;
}>()(
  Effect.gen(function* () {
    const betterAuth = yield* BetterAuth;
    const resolver = yield* WorkspaceActorResolver;

    return Effect.fn("WorkspaceActorHttpMiddleware.provideWorkspaceActor")(
      function* (effect) {
        const request = yield* HttpServerRequest.HttpServerRequest;

        const session = yield* betterAuth.use(
          async (client) =>
            await client.api.getSession({
              headers: request.headers,
            })
        );

        if (session === null) {
          return yield* Effect.fail(new HttpApiError.Unauthorized());
        }

        const rawWorkspaceId = request.headers[WORKSPACE_ID_HEADER];

        if (rawWorkspaceId === undefined) {
          yield* Effect.logDebug("Workspace header missing", {
            header: WORKSPACE_ID_HEADER,
          });

          return yield* Effect.fail(new HttpApiError.BadRequest());
        }

        const workspaceId = yield* WorkspaceId.makeEffect(rawWorkspaceId).pipe(
          Effect.mapError(() => new HttpApiError.BadRequest())
        );

        const actor = yield* resolver.resolve({
          userId: UserId.make(session.user.id),
          workspaceId,
        });

        return yield* effect.pipe(
          Effect.provideService(WorkspaceActor, WorkspaceActor.of(actor))
        );
      },
      Effect.catchTags({
        "auth/BetterAuthError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "runtime-server/WorkspaceAccessDeniedError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    );
  })
);
