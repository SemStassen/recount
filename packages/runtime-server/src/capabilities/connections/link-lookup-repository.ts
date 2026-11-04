import {
  Database,
  clientIntegrationsTable,
  projectIntegrationsTable,
} from "@recount/db";
import {
  ClientIntegration,
  IntegrationProvider,
  ProjectIntegration,
} from "@recount/domain/connections";
import { ExternalScopeId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const ExternalScope = Schema.Struct({
  provider: IntegrationProvider,
  externalScopeId: ExternalScopeId,
});

interface LinkLookupRepositoryShape {
  readonly listClientIntegrations: (
    externalScope: typeof ExternalScope.Type
  ) => Effect.Effect<Array<ClientIntegration>>;
  readonly listProjectIntegrations: (
    externalScope: typeof ExternalScope.Type
  ) => Effect.Effect<Array<ProjectIntegration>>;
}

/** Reads the links between local records and the records of one External Scope. */
export class LinkLookupRepository extends Context.Service<
  LinkLookupRepository,
  LinkLookupRepositoryShape
>()("@recount/runtime-server/connections/LinkLookupRepository") {
  static readonly layer = Layer.effect(
    LinkLookupRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const listClientIntegrationsByExternalScope = SqlSchema.findAll({
        Request: ExternalScope,
        Result: ClientIntegration,
        execute: (externalScope) =>
          database.drizzle
            .select()
            .from(clientIntegrationsTable)
            .where(
              and(
                eq(
                  clientIntegrationsTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(clientIntegrationsTable.provider, externalScope.provider),
                eq(
                  clientIntegrationsTable.externalScopeId,
                  externalScope.externalScopeId
                )
              )
            )
            .execute(),
      });

      const listProjectIntegrationsByExternalScope = SqlSchema.findAll({
        Request: ExternalScope,
        Result: ProjectIntegration,
        execute: (externalScope) =>
          database.drizzle
            .select()
            .from(projectIntegrationsTable)
            .where(
              and(
                eq(
                  projectIntegrationsTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(projectIntegrationsTable.provider, externalScope.provider),
                eq(
                  projectIntegrationsTable.externalScopeId,
                  externalScope.externalScopeId
                )
              )
            )
            .execute(),
      });

      return LinkLookupRepository.of({
        listClientIntegrations: Effect.fn(
          "LinkLookupRepository.listClientIntegrations"
        )(function* (externalScope) {
          return yield* listClientIntegrationsByExternalScope(
            externalScope
          ).pipe(Effect.orDie);
        }),
        listProjectIntegrations: Effect.fn(
          "LinkLookupRepository.listProjectIntegrations"
        )(function* (externalScope) {
          return yield* listProjectIntegrationsByExternalScope(
            externalScope
          ).pipe(Effect.orDie);
        }),
      });
    })
  );
}
