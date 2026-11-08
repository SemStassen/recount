import { Database, workspaceMembersTable } from "@recount/db";
import { ActiveWorkspaceMember } from "@recount/domain/workspace-member";
import { WorkspaceId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface WorkspaceMemberCreationRepositoryShape {
  readonly insert: (params: {
    workspaceId: WorkspaceId;
    workspaceMember: ActiveWorkspaceMember;
  }) => Effect.Effect<ActiveWorkspaceMember>;
  readonly update: (params: {
    workspaceId: WorkspaceId;
    workspaceMember: ActiveWorkspaceMember;
  }) => Effect.Effect<ActiveWorkspaceMember>;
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

      const insertWorkspaceMember = SqlSchema.findOne({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          workspaceMember: ActiveWorkspaceMember,
        }),
        Result: ActiveWorkspaceMember,
        execute: ({ workspaceId, workspaceMember }) =>
          database.drizzle
            .insert(workspaceMembersTable)
            .values({
              ...workspaceMember,
              workspaceId,
            })
            .onConflictDoNothing({ target: workspaceMembersTable.id })
            .returning()
            .execute(),
      });

      const updateWorkspaceMember = SqlSchema.findOne({
        Request: Schema.Struct({
          workspaceId: WorkspaceId,
          workspaceMember: ActiveWorkspaceMember,
        }),
        Result: ActiveWorkspaceMember,
        execute: ({ workspaceId, workspaceMember }) =>
          database.drizzle
            .update(workspaceMembersTable)
            // An Active Member's email comes from its User, so a claimed Member drops its own.
            .set({ ...workspaceMember, email: null })
            .where(
              and(
                eq(workspaceMembersTable.workspaceId, workspaceId),
                eq(workspaceMembersTable.id, workspaceMember.id)
              )
            )
            .returning()
            .execute(),
      });

      return WorkspaceMemberCreationRepository.of({
        insert: Effect.fn("WorkspaceMemberCreationRepository.insert")(
          function* (params) {
            return yield* insertWorkspaceMember(params).pipe(Effect.orDie);
          }
        ),
        update: Effect.fn("WorkspaceMemberCreationRepository.update")(
          function* (params) {
            return yield* updateWorkspaceMember(params).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
