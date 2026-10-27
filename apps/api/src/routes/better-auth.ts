import { BetterAuth } from "@recount/runtime-server/auth";
import { Effect, Option, Schema } from "effect";
import {
  HttpRouter,
  HttpServerError,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

import { RateLimits } from "../rate-limits.ts";

// Covers every endpoint that sends or checks a login code.
const decodeRequestWithEmail = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ email: Schema.String }))
);

export const BetterAuthRouterLayer = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const betterAuth = yield* BetterAuth;
    const rateLimits = yield* RateLimits;

    yield* router.add("*", "/api/auth/*", (request) =>
      Effect.gen(function* () {
        const webRequest = yield* HttpServerRequest.toWeb(request).pipe(
          Effect.mapError(
            (reason) => new HttpServerError.HttpServerError({ reason })
          )
        );

        const email = decodeRequestWithEmail(
          yield* Effect.promise(async () => await webRequest.clone().text())
        );

        if (
          Option.isSome(email) &&
          !(yield* rateLimits.allows(
            "authEmail",
            email.value.email.toLowerCase()
          ))
        ) {
          return yield* HttpServerResponse.json(
            { code: "TOO_MANY_REQUESTS", message: "Too many requests." },
            { status: 429 }
          );
        }

        const webResponse = yield* betterAuth.use(
          async (client) => await client.handler(webRequest)
        );

        return HttpServerResponse.fromWeb(webResponse);
      })
    );
  })
);
