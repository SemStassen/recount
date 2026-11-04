import { Database, integrationsTable } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { Integration } from "./integration.ts";

interface IntegrationQueriesShape {
  readonly list: Effect.Effect<Array<Integration>>;
}

export class IntegrationQueries extends Context.Service<
  IntegrationQueries,
  IntegrationQueriesShape
>()("@recount/runtime-server/integrations/IntegrationQueries") {
  static readonly layer = Layer.effect(
    IntegrationQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const listIntegrations = SqlSchema.findAll({
        Request: Schema.Void,
        Result: Integration,
        execute: () =>
          database.drizzle
            .select()
            .from(integrationsTable)
            .where(
              eq(integrationsTable.workspaceId, workspaceActor.workspaceId)
            ),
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
