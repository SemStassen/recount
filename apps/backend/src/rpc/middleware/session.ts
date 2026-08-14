import { BetterAuth } from "@recount/auth";
import { SessionId, UserId } from "@recount/kernel";
import { SessionContext } from "@recount/protocol";
import {
  InternalServerError,
  UnauthorizedError,
} from "@recount/protocol/rpc/v1/errors";
import { SessionRpcMiddleware } from "@recount/protocol/rpc/v1/middleware";
import { Effect, Layer } from "effect";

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
            return yield* Effect.fail(new UnauthorizedError());
          }

          const sessionId = yield* SessionId.makeEffect(
            authenticated.session.id
          );
          const userId = yield* UserId.makeEffect(authenticated.user.id);

          return yield* effect.pipe(
            Effect.provideService(
              SessionContext,
              SessionContext.of({
                session: { id: sessionId },
                user: { id: userId },
              })
            )
          );
        },
        Effect.catchTags({
          "auth/BetterAuthError": () => Effect.fail(new InternalServerError()),
          SchemaError: () => Effect.fail(new InternalServerError()),
        })
      )
    );
  })
);
