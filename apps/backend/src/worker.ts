import { Database, DatabaseTransactionLayer, PgPool } from "@recount/db";
import { HttpUrlString } from "@recount/kernel";
import { Mailer } from "@recount/notifications";
import * as Cloudflare from "alchemy/Cloudflare";
import { Config, Effect, Layer, Path } from "effect";
import {
  Etag,
  HttpPlatform,
  HttpRouter,
  HttpServerError,
} from "effect/unstable/http";

import { Hyperdrive } from "../../../infra/database.ts";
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
      BETTER_AUTH_URL: Config.schema(HttpUrlString, "BETTER_AUTH_URL"),
    });

    const DatabaseLayer = Database.layer.pipe(
      Layer.provideMerge(
        PgPool.layer({
          connectionString: yield* hyperdrive.connectionString,
        })
      )
    );

    const TransactionLayer = DatabaseTransactionLayer.pipe(
      Layer.provide(DatabaseLayer)
    );

    const InfrastructureLayer = Layer.mergeAll(
      DatabaseLayer,
      TransactionLayer,
      Mailer.layerDev,
      Etag.layer,
      HttpPlatformLayer,
      Path.layer
    );

    const RuntimeLayer = BackendLayer.pipe(Layer.provide(InfrastructureLayer));

    const fetch = yield* HttpRouter.toHttpEffect(RuntimeLayer).pipe(
      Effect.orDie
    );

    return {
      fetch: fetch.pipe(
        Effect.catchCause((cause) =>
          HttpServerError.causeResponse(cause).pipe(
            Effect.map(([response]) => response)
          )
        )
      ),
    };
  }).pipe(Effect.provide(Cloudflare.Hyperdrive.ConnectBinding))
);
