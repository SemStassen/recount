import { Database, workspaceInvitationsTable } from "@recount/db";
import {
  EmailAddress,
  WorkspaceActor,
  WorkspaceInvitationId,
  RepositoryError,
} from "@recount/kernel";
import type { WorkspaceInvitation } from "@recount/modules/workspace-invitation";
import { WorkspaceInvitationNotFoundError } from "@recount/modules/workspace-invitation";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors, mapSqlSchemaErrors } from "#shared/sql-errors.ts";

import { WorkspaceInvitationRow } from "./workspace-invitation-row.ts";

interface WorkspaceInvitationRepositoryShape {
  readonly getById: (
    id: WorkspaceInvitationId
  ) => Effect.Effect<
    WorkspaceInvitation,
    WorkspaceInvitationNotFoundError | RepositoryError.Unexpected
  >;
  readonly listPending: (params: {
    email: EmailAddress;
  }) => Effect.Effect<
    ReadonlyArray<WorkspaceInvitation>,
    RepositoryError.Unexpected
  >;
  readonly insert: (
    invitation: WorkspaceInvitation
  ) => Effect.Effect<WorkspaceInvitation, RepositoryError.Unexpected>;
  readonly update: (
    invitation: WorkspaceInvitation
  ) => Effect.Effect<WorkspaceInvitation, RepositoryError.Unexpected>;
}

export class WorkspaceInvitationRepository extends Context.Service<
  WorkspaceInvitationRepository,
  WorkspaceInvitationRepositoryShape
>()("@recount/runtime-server/WorkspaceInvitationRepository") {
  static readonly make = Effect.gen(function* () {
    const database = yield* Database;
    const actor = yield* WorkspaceActor;

    const getById = SqlSchema.findOne({
      Request: WorkspaceInvitationId,
      Result: WorkspaceInvitationRow,
      execute: (id) =>
        database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .where(
            and(
              eq(workspaceInvitationsTable.id, id),
              eq(workspaceInvitationsTable.workspaceId, actor.workspaceId)
            )
          )
          .limit(1)
          .execute(),
    });

    const listPending = SqlSchema.findAll({
      Request: Schema.Struct({ email: EmailAddress }),
      Result: WorkspaceInvitationRow,
      execute: (params) =>
        database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .where(
            and(
              eq(workspaceInvitationsTable.workspaceId, actor.workspaceId),
              eq(workspaceInvitationsTable.email, params.email),
              eq(workspaceInvitationsTable.status, "pending")
            )
          )
          .execute(),
    });

    const update = SqlSchema.findOne({
      Request: WorkspaceInvitationRow,
      Result: WorkspaceInvitationRow,
      execute: (invitation) =>
        database.drizzle
          .update(workspaceInvitationsTable)
          .set({
            email: invitation.email,
            status: invitation.status,
            expiresAt: invitation.expiresAt,
          })
          .where(
            and(
              eq(workspaceInvitationsTable.id, invitation.id),
              eq(workspaceInvitationsTable.workspaceId, actor.workspaceId)
            )
          )
          .returning()
          .execute(),
    });

    const insert = SqlSchema.findOne({
      Request: WorkspaceInvitationRow,
      Result: WorkspaceInvitationRow,
      execute: (invitation) =>
        database.drizzle
          .insert(workspaceInvitationsTable)
          .values({ ...invitation, workspaceId: actor.workspaceId })
          .returning()
          .execute(),
    });

    return WorkspaceInvitationRepository.of({
      getById: Effect.fn("WorkspaceInvitationRepository.getById")(
        function* (id) {
          return yield* getById(id).pipe(
            mapFindOneErrors({
              onEmptyResult: () =>
                new WorkspaceInvitationNotFoundError({ invitationId: id }),
            })
          );
        }
      ),
      listPending: (params) => listPending(params).pipe(mapSqlSchemaErrors),
      insert: (invitation) =>
        insert(invitation).pipe(
          mapFindOneErrors({
            onEmptyResult: (cause) => new RepositoryError.Unexpected({ cause }),
          })
        ),
      update: (invitation) =>
        update(invitation).pipe(
          mapFindOneErrors({
            onEmptyResult: (cause) => new RepositoryError.Unexpected({ cause }),
          })
        ),
    });
  });

  static readonly layer = Layer.effect(
    WorkspaceInvitationRepository,
    WorkspaceInvitationRepository.make
  );
}
