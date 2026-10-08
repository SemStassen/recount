import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { Database, DatabaseTransactionLayer, PgPool } from "@recount/db";
import { Mailer } from "@recount/notifications";
import { Config, Effect, Layer } from "effect";
import { HttpMiddleware, HttpRouter } from "effect/http";

import { BackendLayer } from "./composition.ts";

const DatabaseLayer = Layer.unwrap(
  Effect.gen(function* () {
    const connectionString = yield* Config.Redacted("DATABASE_URL");

    return Layer.merge(
      Database.layer({ connectionString }),
      PgPool.layer({ connectionString })
    );
  })
);

const TransactionLayer = DatabaseTransactionLayer.pipe(
  Layer.provide(DatabaseLayer)
);

const InfrastructureLayer = Layer.mergeAll(
  DatabaseLayer,
  TransactionLayer,
  Mailer.layerDev,
  Layer.succeed(
    HttpMiddleware.TracerDisabledWhen,
    (request) => request.method === "OPTIONS"
  ),
  BunHttpServer.layerConfig(
    Config.all({
      port: Config.Port("PORT"),
      idleTimeout: Config.succeed(120),
    })
  )
);

const HttpServerLayer = HttpRouter.serve(BackendLayer).pipe(
  Layer.provide(InfrastructureLayer)
);

BunRuntime.runMain(Layer.launch(HttpServerLayer));
