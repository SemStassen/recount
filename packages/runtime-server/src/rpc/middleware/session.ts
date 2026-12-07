import { UserActor } from "@recount/kernel";
import { SessionRpcMiddleware } from "@recount/protocol/rpc/middleware";
import { Effect, Layer } from "effect";

import { SessionAuthentication } from "./session-authentication.ts";

export const sessionRpcMiddlewareLayer = Layer.effect(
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
