import {
  Database,
  integrationCredentialsTable,
  integrationsTable,
} from "@recount/db";
import type { RepositoryError } from "@recount/kernel";
import { WorkspaceActor } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import * as S from "effect/Schema";
import { SqlSchema } from "effect/unstable/sql";

import { mapSqlSchemaErrors } from "#shared/sql-errors.ts";

import { Integration } from "./integration.ts";

interface IntegrationQueriesShape {
  readonly list: () => Effect.Effect<
    Array<Integration>,
    RepositoryError.Unexpected
  >;
}

export class IntegrationQueries extends Context.Service<
  IntegrationQueries,
  IntegrationQueriesShape
>()("@recount/integrations/IntegrationQueries") {
  static readonly layer = Layer.effect(
    IntegrationQueries,
    Effect.gen(function* () {
      const database = yield* Database;

      const workspaceActor = yield* WorkspaceActor;

      const listIntegrations = SqlSchema.findAll({
        Request: S.Void,
        Result: Integration,
        execute: () =>
          database.drizzle
            .select()
            .from(integrationCredentialsTable)
            .where(
              eq(integrationsTable.workspaceId, workspaceActor.workspaceId)
            ),
      });

      return IntegrationQueries.of({
        list: Effect.fn("IntegrationQueries.list")(function* () {
          return yield* listIntegrations().pipe(mapSqlSchemaErrors);
        }),
      });
    })
  );
}
