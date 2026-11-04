import { Database, clientLinksTable, projectLinksTable } from "@recount/db";
import {
  ClientLink,
  IntegrationProvider,
  ProjectLink,
} from "@recount/domain/connector";
import { ExternalScopeId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const ExternalScope = Schema.Struct({
  provider: IntegrationProvider,
  externalScopeId: ExternalScopeId,
});

interface LinkLookupRepositoryShape {
  readonly listClientLinks: (
    externalScope: typeof ExternalScope.Type
  ) => Effect.Effect<Array<ClientLink>>;
  readonly listProjectLinks: (
    externalScope: typeof ExternalScope.Type
  ) => Effect.Effect<Array<ProjectLink>>;
}

/** Reads the links between local records and the records of one External Scope. */
export class LinkLookupRepository extends Context.Service<
  LinkLookupRepository,
  LinkLookupRepositoryShape
>()("@recount/runtime-server/connector/LinkLookupRepository") {
  static readonly layer = Layer.effect(
    LinkLookupRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const listClientLinksByExternalScope = SqlSchema.findAll({
        Request: ExternalScope,
        Result: ClientLink,
        execute: (externalScope) =>
          database.drizzle
            .select()
            .from(clientLinksTable)
            .where(
              and(
                eq(clientLinksTable.workspaceId, workspaceActor.workspaceId),
                eq(clientLinksTable.provider, externalScope.provider),
                eq(
                  clientLinksTable.externalScopeId,
                  externalScope.externalScopeId
                )
              )
            )
            .execute(),
      });

      const listProjectLinksByExternalScope = SqlSchema.findAll({
        Request: ExternalScope,
        Result: ProjectLink,
        execute: (externalScope) =>
          database.drizzle
            .select()
            .from(projectLinksTable)
            .where(
              and(
                eq(projectLinksTable.workspaceId, workspaceActor.workspaceId),
                eq(projectLinksTable.provider, externalScope.provider),
                eq(
                  projectLinksTable.externalScopeId,
                  externalScope.externalScopeId
                )
              )
            )
            .execute(),
      });

      return LinkLookupRepository.of({
        listClientLinks: Effect.fn("LinkLookupRepository.listClientLinks")(
          function* (externalScope) {
            return yield* listClientLinksByExternalScope(externalScope).pipe(
              Effect.orDie
            );
          }
        ),
        listProjectLinks: Effect.fn("LinkLookupRepository.listProjectLinks")(
          function* (externalScope) {
            return yield* listProjectLinksByExternalScope(externalScope).pipe(
              Effect.orDie
            );
          }
        ),
      });
    })
  );
}
