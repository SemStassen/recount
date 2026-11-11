import { Database, workspaceMembersTable } from "@recount/db";
import { WorkspaceMember } from "@recount/domain/workspace-member";
import {
  WorkspaceMemberValues,
  workspaceMemberValues,
} from "@recount/domain/workspace-member/ports";
import { WorkspaceId, WorkspaceMemberId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface WorkspaceMemberCreationRepositoryShape {
  /** Locks the row until the transaction ends, so a concurrent claim waits and then reads it again. */
  readonly getById: (params: {
    workspaceId: WorkspaceId;
    workspaceMemberId: WorkspaceMemberId;
  }) => Effect.Effect<WorkspaceMember>;
  readonly insert: (params: {
    workspaceId: WorkspaceId;
    workspaceMember: WorkspaceMember;
  }) => Effect.Effect<WorkspaceMember>;
  readonly update: (params: {
    workspaceId: WorkspaceId;
    workspaceMember: WorkspaceMember;
  }) => Effect.Effect<WorkspaceMember>;
}

export class WorkspaceMemberCreationRepository extends Context.Service<
  WorkspaceMemberCreationRepository,
  WorkspaceMemberCreationRepositoryShape
>()(
  "@recount/runtime-server/workspace-member/WorkspaceMemberCreationRepository"
) {
  static readonly layer = Layer.effect(
    WorkspaceMemberCreationRepository,
    Effect.gen(function* () {
      const database = yield* Database;

      const getWorkspaceMember = SqlSchema.findOne({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          workspaceMemberId: WorkspaceMemberId,
        }),
        Result: WorkspaceMember,
        execute: ({ workspaceId, workspaceMemberId }) =>
          database.drizzle
            .select()
            .from(workspaceMembersTable)
            .where(
              and(
                eq(workspaceMembersTable.workspaceId, workspaceId),
                eq(workspaceMembersTable.id, workspaceMemberId)
              )
            )
            .for("update")
            .execute(),
      });

      const insertWorkspaceMember = SqlSchema.findOne({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          id: WorkspaceMemberId,
          values: WorkspaceMemberValues,
        }),
        Result: WorkspaceMember,
        execute: ({ workspaceId, id, values }) =>
          database.drizzle
            .insert(workspaceMembersTable)
            .values({ ...values, id, workspaceId })
            .returning()
            .execute(),
      });

      const updateWorkspaceMember = SqlSchema.findOne({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          id: WorkspaceMemberId,
          values: WorkspaceMemberValues,
        }),
        Result: WorkspaceMember,
        execute: ({ workspaceId, id, values }) =>
          database.drizzle
            .update(workspaceMembersTable)
            .set(values)
            .where(
              and(
                eq(workspaceMembersTable.workspaceId, workspaceId),
                eq(workspaceMembersTable.id, id)
              )
            )
            .returning()
            .execute(),
      });

      return WorkspaceMemberCreationRepository.of({
        // An invitation references the Member with a foreign key, so a missing row is a defect.
        getById: Effect.fn("WorkspaceMemberCreationRepository.getById")(
          function* (params) {
            return yield* getWorkspaceMember(params).pipe(Effect.orDie);
          }
        ),
        insert: Effect.fn("WorkspaceMemberCreationRepository.insert")(
          function* ({ workspaceId, workspaceMember }) {
            return yield* insertWorkspaceMember({
              workspaceId,
              id: workspaceMember.id,
              values: workspaceMemberValues(workspaceMember),
            }).pipe(Effect.orDie);
          }
        ),
        update: Effect.fn("WorkspaceMemberCreationRepository.update")(
          function* ({ workspaceId, workspaceMember }) {
            return yield* updateWorkspaceMember({
              workspaceId,
              id: workspaceMember.id,
              values: workspaceMemberValues(workspaceMember),
            }).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
