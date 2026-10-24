import { BetterAuth } from "@recount/runtime-server/auth";
import { Effect } from "effect";
import {
  HttpRouter,
  HttpServerError,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

export const BetterAuthRouterLayer = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const betterAuth = yield* BetterAuth;

    yield* router.add("*", "/api/auth/*", (request) =>
      Effect.gen(function* () {
        const webRequest = yield* HttpServerRequest.toWeb(request).pipe(
          Effect.mapError(
            (reason) => new HttpServerError.HttpServerError({ reason })
          )
        );

        const webResponse = yield* betterAuth.use(
          async (client) => await client.handler(webRequest)
        );

        return HttpServerResponse.fromWeb(webResponse);
      })
    );
  })
);
