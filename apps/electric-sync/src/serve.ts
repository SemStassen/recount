import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { Config, Layer } from "effect";
import { HttpRouter } from "effect/unstable/http";

import { ElectricSyncLayer } from "./composition.ts";

const HttpServerLayer = HttpRouter.serve(ElectricSyncLayer).pipe(
  Layer.provide(
    BunHttpServer.layerConfig(
      Config.all({
        port: Config.withDefault(Config.port("PORT"), 3476),
        idleTimeout: Config.succeed(120),
      })
    )
  )
);

BunRuntime.runMain(Layer.launch(HttpServerLayer));
