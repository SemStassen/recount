import { Database, workspaceMembersTable } from "@recount/db";
import { ActiveWorkspaceMember } from "@recount/domain/workspace-member";
import { WorkspaceId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import type { Option } from "effect";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface WorkspaceMemberCreationRepositoryShape {
  readonly insertActive: (params: {
    workspaceId: WorkspaceId;
    activeWorkspaceMember: ActiveWorkspaceMember;
  }) => Effect.Effect<ActiveWorkspaceMember>;
  /** None when the Member is no longer Imported, because another User claimed it first. */
  readonly updateImported: (params: {
    workspaceId: WorkspaceId;
    activeWorkspaceMember: ActiveWorkspaceMember;
  }) => Effect.Effect<Option.Option<ActiveWorkspaceMember>>;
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

      const insertActiveWorkspaceMember = SqlSchema.findOne({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          activeWorkspaceMember: ActiveWorkspaceMember,
        }),
        Result: ActiveWorkspaceMember,
        execute: ({ workspaceId, activeWorkspaceMember }) =>
          database.drizzle
            .insert(workspaceMembersTable)
            .values({
              ...activeWorkspaceMember,
              workspaceId,
            })
            .onConflictDoNothing({ target: workspaceMembersTable.id })
            .returning()
            .execute(),
      });

      const updateImportedWorkspaceMember = SqlSchema.findOneOption({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          activeWorkspaceMember: ActiveWorkspaceMember,
        }),
        Result: ActiveWorkspaceMember,
        execute: ({ workspaceId, activeWorkspaceMember }) =>
          database.drizzle
            .update(workspaceMembersTable)
            .set(activeWorkspaceMember)
            .where(
              and(
                eq(workspaceMembersTable.workspaceId, workspaceId),
                eq(workspaceMembersTable.id, activeWorkspaceMember.id),
                // A concurrent claim waits on this row and then matches nothing.
                eq(workspaceMembersTable.status, "imported")
              )
            )
            .returning()
            .execute(),
      });

      return WorkspaceMemberCreationRepository.of({
        insertActive: Effect.fn(
          "WorkspaceMemberCreationRepository.insertActive"
        )(function* (params) {
          return yield* insertActiveWorkspaceMember(params).pipe(Effect.orDie);
        }),
        updateImported: Effect.fn(
          "WorkspaceMemberCreationRepository.updateImported"
        )(function* (params) {
          return yield* updateImportedWorkspaceMember(params).pipe(
            Effect.orDie
          );
        }),
      });
    })
  );
}
