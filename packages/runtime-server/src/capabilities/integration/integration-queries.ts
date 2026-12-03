import { Database, integrationsTable } from "@recount/db";
import { requirePermission, WorkspaceActor } from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { Integration } from "./integration.ts";

interface IntegrationQueriesShape {
  readonly list: Effect.Effect<ReadonlyArray<Integration>, AuthorizationError>;
}

export class IntegrationQueries extends Context.Service<
  IntegrationQueries,
  IntegrationQueriesShape
>()("@recount/runtime-server/integration/IntegrationQueries") {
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
            )
            .execute(),
      });

      return IntegrationQueries.of({
        list: Effect.gen(function* () {
          yield* requirePermission(workspaceActor, "integrations:write");

          return yield* listIntegrations().pipe(Effect.orDie);
        }).pipe(Effect.withSpan("IntegrationQueries.list")),
      });
    })
  );
}
