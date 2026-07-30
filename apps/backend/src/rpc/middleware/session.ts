import { BetterAuth } from "@recount/auth";
import { SessionId, UserId } from "@recount/kernel";
import { InternalServerError, UnauthorizedError } from "@recount/rpc/v1";
import { SessionContext } from "@recount/runtime-server";
import { Effect, Layer, Schema } from "effect";
import { RpcMiddleware } from "effect/unstable/rpc";

export class SessionRpcMiddleware extends RpcMiddleware.Service<
  SessionRpcMiddleware,
  { provides: SessionContext }
>()("@recount/backend/rpc/SessionRpcMiddleware", {
  error: Schema.Union([UnauthorizedError, InternalServerError]),
}) {
  static readonly layer = Layer.effect(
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
            "auth/BetterAuthError": () =>
              Effect.fail(new InternalServerError()),
            SchemaError: () => Effect.fail(new InternalServerError()),
          })
        )
      );
    })
  );
}
