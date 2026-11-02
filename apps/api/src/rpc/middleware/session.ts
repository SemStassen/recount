import { EmailAddress, UserActor, SessionId, UserId } from "@recount/kernel";
import { SessionRpcMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { BetterAuth } from "@recount/runtime-server/auth";
import { Effect, Layer } from "effect";
import { HttpApiError } from "effect/http-api";

export const sessionRpcMiddlewareLayer = Layer.effect(
  SessionRpcMiddleware,
  Effect.gen(function* () {
    const betterAuth = yield* BetterAuth;

    return SessionRpcMiddleware.of(
      Effect.fn("SessionRpcMiddleware.provideUserActor")(function* (
        effect,
        { headers }
      ) {
        const authenticated = yield* betterAuth.use(
          async (client) =>
            await client.api.getSession({
              headers: new globalThis.Headers(Object.entries(headers)),
            })
        );

        if (authenticated === null) {
          return yield* HttpApiError.Unauthorized.make();
        }

        const sessionId = SessionId.make(authenticated.session.id);

        const userId = UserId.make(authenticated.user.id);

        const actor = UserActor.of({
          sessionId,
          userId,
          fullName: authenticated.user.name,
          email: EmailAddress.make(authenticated.user.email),
          emailVerified: authenticated.user.emailVerified,
        });

        return yield* effect.pipe(Effect.provideService(UserActor, actor));
      })
    );
  })
);
