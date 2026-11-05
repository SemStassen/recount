import { Database, integrationsTable } from "@recount/db";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { Integration } from "./integration.ts";

interface IntegrationQueriesShape {
  readonly list: Effect.Effect<Array<Integration>>;
}

export class IntegrationQueries extends Context.Service<
  IntegrationQueries,
  IntegrationQueriesShape
>()("@recount/runtime-server/integration/IntegrationQueries") {
  static readonly layer = Layer.effect(
    IntegrationQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const listIntegrations = SqlSchema.findAll({
        Request: Schema.Void,
        Result: Integration,
        execute: () => database.drizzle.select().from(integrationsTable),
      });

      return IntegrationQueries.of({
        list: listIntegrations().pipe(
          Effect.orDie,
          Effect.withSpan("IntegrationQueries.list")
        ),
      });
    })
  );
}
