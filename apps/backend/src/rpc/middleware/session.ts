import { BetterAuth } from "@recount/auth";
import { SessionId, UserId } from "@recount/kernel";
import { SessionContext } from "@recount/protocol";
import { SessionRpcMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Layer } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

export const SessionRpcMiddlewareLayer = Layer.effect(
  SessionRpcMiddleware,
  Effect.gen(function* () {
    const betterAuth = yield* BetterAuth;

    return SessionRpcMiddleware.of(
      Effect.fn("SessionRpcMiddleware.provideSessionContext")(
        function* (effect, { headers }) {
          const authenticated = yield* betterAuth.use(
            async (client) =>
              await client.api.getSession({
                headers: new globalThis.Headers(Object.entries(headers)),
              })
          );

          if (authenticated === null) {
            return yield* Effect.fail(new HttpApiError.Unauthorized());
          }

          const sessionId = SessionId.make(authenticated.session.id);

          const userId = UserId.make(authenticated.user.id);

          return yield* effect.pipe(
            Effect.provideService(
              SessionContext,
              SessionContext.of({
                session: { id: sessionId },
                user: { id: userId, fullName: authenticated.user.name },
              })
            )
          );
        },
        Effect.catchTags({
          "auth/BetterAuthError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    );
  })
);
