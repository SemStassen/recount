import { Database, workspaceMembersTable } from "@recount/db";
import { WorkspaceMember } from "@recount/domain/workspace-member";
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

    const getActingWorkspaceMember = SqlSchema.findOne({
      Request: Schema.Void,
      Result: WorkspaceMember,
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

    const updateWorkspaceMember = SqlSchema.findOne({
      Request: Schema.Struct({
        id: WorkspaceMemberId,
        values: WorkspaceMemberValues,
      }),
      Result: WorkspaceMember,
      // The repository holds only the acting Member, so any other id updates nothing.
      execute: ({ id, values }) =>
        database.drizzle
          .update(workspaceMembersTable)
          .set(values)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId),
              eq(workspaceMembersTable.id, workspaceActor.workspaceMemberId),
              eq(workspaceMembersTable.id, id)
            )
          )
          .returning()
          .execute(),
    });

    return WorkspaceMemberRepository.of({
      // The Workspace middleware verified the acting membership, so a missing row is a defect.
      getActingMember: getActingWorkspaceMember().pipe(
        Effect.orDie,
        Effect.withSpan("WorkspaceMemberRepository.getActingMember")
      ),
      update: Effect.fn("WorkspaceMemberRepository.update")(function* (member) {
        return yield* updateWorkspaceMember({
          id: member.id,
          values: member,
        }).pipe(Effect.orDie);
      }),
    });
  })
);
