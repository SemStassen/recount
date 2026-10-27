import { BetterAuth } from "@recount/runtime-server/auth";
import { Effect, Option, Schema } from "effect";
import {
  HttpRouter,
  HttpServerError,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

import { RateLimits } from "../rate-limits.ts";

// Every request that sends or checks a login code names the email address.
// Count it against the address and the client, whatever the endpoint.
const decodeRequestWithEmail = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ email: Schema.String }))
);

const tooManyRequestsResponse = HttpServerResponse.jsonUnsafe(
  {
    code: "TOO_MANY_REQUESTS",
    message: "Too many requests. Please try again later.",
  },
  { status: 429, headers: { "retry-after": "60" } }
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

        if (webRequest.method === "POST") {
          const clientIp = webRequest.headers.get("cf-connecting-ip");

          if (
            clientIp !== null &&
            !(yield* rateLimits.allows("authIp", clientIp))
          ) {
            return tooManyRequestsResponse;
          }

          const body = yield* Effect.promise(
            async () => await webRequest.clone().text()
          );

          const email = decodeRequestWithEmail(body).pipe(
            Option.map((json) => json.email.trim().toLowerCase())
          );

          if (
            Option.isSome(email) &&
            !(yield* rateLimits.allows("authEmail", email.value))
          ) {
            return tooManyRequestsResponse;
          }
        }

        const webResponse = yield* betterAuth.use(
          async (client) => await client.handler(webRequest)
        );

        return HttpServerResponse.fromWeb(webResponse);
      })
    );
  })
);
