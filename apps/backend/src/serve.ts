import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { Database, NodePgClientLayer } from "@recount/db";
import { Config, Layer } from "effect";
import { HttpMiddleware, HttpRouter } from "effect/unstable/http";

import { BackendLayer } from "./composition.ts";

const HttpServerLayer = HttpRouter.serve(BackendLayer).pipe(
  Layer.provide(Database.layer.pipe(Layer.provide(NodePgClientLayer))),
  Layer.provideMerge(
    Layer.succeed(
      HttpMiddleware.TracerDisabledWhen,
      (request) => request.method === "OPTIONS"
    )
  ),
  Layer.provide(
    BunHttpServer.layerConfig(
      Config.all({
        port: Config.port("PORT"),
        idleTimeout: Config.succeed(120),
      })
    )
  )
);

BunRuntime.runMain(Layer.launch(HttpServerLayer));
