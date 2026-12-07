import { EmailAddress, SessionId, UserActor, UserId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import type { Headers } from "effect/http";
import { HttpApiError } from "effect/http-api";

import { BetterAuth } from "#auth";

interface SessionAuthenticationShape {
  readonly authenticate: (
    headers: Headers.Headers
  ) => Effect.Effect<UserActor["Service"], HttpApiError.Unauthorized>;
}

export class SessionAuthentication extends Context.Service<
  SessionAuthentication,
  SessionAuthenticationShape
>()("@recount/runtime-server/SessionAuthentication") {
  static readonly layer = Layer.effect(
    SessionAuthentication,
    Effect.gen(function* () {
      const betterAuth = yield* BetterAuth;

      return SessionAuthentication.of({
        authenticate: Effect.fn("SessionAuthentication.authenticate")(
          function* (headers) {
            const authenticated = yield* betterAuth.use(
              async (client) =>
                await client.api.getSession({
                  headers: new globalThis.Headers(Object.entries(headers)),
                })
            );

            if (authenticated === null) {
              return yield* new HttpApiError.Unauthorized();
            }

            return UserActor.of({
              sessionId: SessionId.make(authenticated.session.id),
              userId: UserId.make(authenticated.user.id),
              fullName: authenticated.user.name,
              email: EmailAddress.make(authenticated.user.email),
              emailVerified: authenticated.user.emailVerified,
            });
          }
        ),
      });
    })
  );
}
