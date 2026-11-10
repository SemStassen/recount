import { Database, workspaceMembersTable } from "@recount/db";
import { ActiveWorkspaceMember } from "@recount/domain/workspace-member";
import {
  WorkspaceMemberRepository,
  WorkspaceMemberValues,
} from "@recount/domain/workspace-member/ports";
import { WorkspaceActor, WorkspaceMemberId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const workspaceMemberRepositoryPgLayer = Layer.effect(
  WorkspaceMemberRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getActingActiveWorkspaceMember = SqlSchema.findOne({
      Request: Schema.Void,
      Result: ActiveWorkspaceMember,
      execute: () =>
        database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId),
              eq(workspaceMembersTable.id, workspaceActor.workspaceMemberId)
            )
          )
          .limit(1)
          .for("no key update")
          .execute(),
    });

    const update = SqlSchema.findOne({
      Request: Schema.Struct({
        workspaceMemberId: WorkspaceMemberId,
        values: WorkspaceMemberValues,
      }),
      Result: ActiveWorkspaceMember,
      // The repository holds only the acting Member, so any other id updates nothing.
      execute: ({ workspaceMemberId, values }) =>
        database.drizzle
          .update(workspaceMembersTable)
          .set(values)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId),
              eq(workspaceMembersTable.id, workspaceActor.workspaceMemberId),
              eq(workspaceMembersTable.id, workspaceMemberId)
            )
          )
          .returning()
          .execute(),
    });

    return WorkspaceMemberRepository.of({
      // The Workspace middleware verified the acting membership, so a missing row is a defect.
      getActingActiveWorkspaceMember: getActingActiveWorkspaceMember().pipe(
        Effect.orDie
      ),
      update: Effect.fn("WorkspaceMemberRepository.update")(
        function* (activeWorkspaceMember) {
          return yield* update({
            workspaceMemberId: activeWorkspaceMember.id,
            values: activeWorkspaceMember,
          }).pipe(Effect.orDie);
        }
      ),
    });
  })
);
