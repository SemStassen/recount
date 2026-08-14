import { Database } from "@recount/db";
import * as Cloudflare from "alchemy/Cloudflare";
import * as SQL from "alchemy/SQL/Postgres";
import { Config, Effect, Layer, Path } from "effect";
import {
  Etag,
  HttpPlatform,
  HttpRouter,
  HttpServerError,
} from "effect/unstable/http";

import { Hyperdrive } from "../../../infra/hyperdrive.ts";
import { BackendWorker } from "../deployment.ts";
import { BackendLayer } from "./composition.ts";

const HttpPlatformLayer = Layer.succeed(HttpPlatform.HttpPlatform, {
  platform: "web",
  compression: {
    algorithms: new Set<HttpPlatform.CompressionAlgorithm>(),
    compressResponse: (response) => Effect.succeed(response),
  },
  fileResponse: () => Effect.die("HttpPlatform.fileResponse is not supported"),
  fileWebResponse: () =>
    Effect.die("HttpPlatform.fileWebResponse is not supported"),
});

export default BackendWorker.make(
  {
    main: import.meta.url,
    compatibility: {
      flags: ["nodejs_compat"],
    },
  },
  Effect.gen(function* () {
    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(Hyperdrive);

    yield* Config.all({
      BETTER_AUTH_SECRET: Config.redacted("BETTER_AUTH_SECRET"),
      BETTER_AUTH_URL: Config.string("BETTER_AUTH_URL"),
    });

    const DatabaseLayer = Database.layer.pipe(
      Layer.provide(
        SQL.PostgresLayer({
          url: hyperdrive.connectionString,
        })
      )
    );

    return {
      fetch: HttpRouter.toHttpEffect(
        BackendLayer.pipe(
          Layer.provide(
            Layer.mergeAll(
              Etag.layer,
              HttpPlatformLayer,
              Path.layer,
              DatabaseLayer
            )
          )
        )
      ).pipe(
        Effect.flatten,
        Effect.catchCause((cause) =>
          HttpServerError.causeResponse(cause).pipe(
            Effect.map(([response]) => response)
          )
        )
      ),
    };
  }).pipe(Effect.provide(Cloudflare.Hyperdrive.ConnectBinding))
);
