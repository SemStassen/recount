import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { Database, DatabaseTransactionLayer, PgPool } from "@recount/db";
import { Mailer } from "@recount/notifications";
import { Config, Layer } from "effect";
import { HttpMiddleware, HttpRouter } from "effect/unstable/http";

import { BackendLayer } from "./composition.ts";

const DatabaseLayer = Database.layer.pipe(
  Layer.provideMerge(
    PgPool.layerFromConfig({
      connectionString: Config.redacted("DATABASE_URL"),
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
  Layer.succeed(
    HttpMiddleware.TracerDisabledWhen,
    (request) => request.method === "OPTIONS"
  ),
  BunHttpServer.layerConfig(
    Config.all({
      port: Config.port("PORT"),
      idleTimeout: Config.succeed(120),
    })
  )
);

const HttpServerLayer = HttpRouter.serve(BackendLayer).pipe(
  Layer.provide(InfrastructureLayer)
);

BunRuntime.runMain(Layer.launch(HttpServerLayer));
