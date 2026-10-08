import { BetterAuth } from "@recount/auth";
import { Database, PgPool } from "@recount/db";
import { Mailer } from "@recount/notifications";
import { WORKSPACE_ID_HEADER } from "@recount/protocol/workspace";
import { WorkspaceActorResolver } from "@recount/runtime-server/auth";
import { Config, Effect, Layer } from "effect";
import { FetchHttpClient, HttpRouter } from "effect/http";

import { ElectricClient } from "./electric-client.ts";
import { WorkspaceActorHttpMiddleware } from "./middleware/workspace-actor.ts";
import {
  ELECTRIC_RESPONSE_HEADERS,
  electricShapeRouterLayer,
} from "./routes/shape.ts";

const DatabaseLayer = Layer.unwrap(
  Effect.gen(function* () {
    const connectionString = yield* Config.Redacted("DATABASE_URL");

    return Layer.merge(
      Database.layer({ connectionString }),
      PgPool.layer({ connectionString })
    );
  })
);

const ElectricClientLayer = ElectricClient.layer.pipe(
  Layer.provide(FetchHttpClient.layer)
);

const ServicesLayer = Layer.mergeAll(
  BetterAuth.layer,
  ElectricClientLayer,
  WorkspaceActorResolver.layer
).pipe(Layer.provide(Layer.mergeAll(DatabaseLayer, Mailer.layerDev)));

export const ElectricSyncLayer = electricShapeRouterLayer.pipe(
  Layer.provide(WorkspaceActorHttpMiddleware.layer),
  Layer.provide(
    HttpRouter.cors({
      allowedOrigins: ["http://localhost:3000", "http://localhost:3001"],
      allowedMethods: ["GET", "OPTIONS"],
      allowedHeaders: [WORKSPACE_ID_HEADER],
      credentials: true,
      exposedHeaders: ELECTRIC_RESPONSE_HEADERS,
    })
  ),
  Layer.provide(ServicesLayer)
);
