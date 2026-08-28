import { BetterAuth } from "@recount/auth";
import { SessionActor, SessionId, UserId } from "@recount/kernel";
import { SessionRpcMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Layer } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

export const SessionRpcMiddlewareLayer = Layer.effect(
  SessionRpcMiddleware,
  Effect.gen(function* () {
    const betterAuth = yield* BetterAuth;

    return SessionRpcMiddleware.of(
      Effect.fn("SessionRpcMiddleware.provideSessionActor")(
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

          const sessionActor = SessionActor.of({
            sessionId,
            userId,
            userFullName: authenticated.user.name,
          });

          return yield* effect.pipe(
            Effect.provideService(SessionActor, sessionActor)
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
