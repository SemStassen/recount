import { Database, workspaceMembersTable } from "@recount/db";
import {
  ActiveWorkspaceMember,
  WorkspaceMember,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import {
  WorkspaceMemberRepository,
  WorkspaceMemberValues,
  workspaceMemberValues,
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

    const findWorkspaceMember = SqlSchema.findOneOption({
      Request: WorkspaceMemberId,
      Result: WorkspaceMember,
      execute: (workspaceMemberId) =>
        database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId),
              eq(workspaceMembersTable.id, workspaceMemberId)
            )
          )
          .limit(1)
          .for("no key update")
          .execute(),
    });

    const listActiveWorkspaceMembers = SqlSchema.findAll({
      Request: Schema.Void,
      Result: ActiveWorkspaceMember,
      execute: () =>
        database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId),
              eq(workspaceMembersTable.status, "active")
            )
          )
          .execute(),
    });

    const updateWorkspaceMember = SqlSchema.findOne({
      Request: Schema.Struct({
        id: WorkspaceMemberId,
        values: WorkspaceMemberValues,
      }),
      Result: WorkspaceMember,
      execute: ({ id, values }) =>
        database.drizzle
          .update(workspaceMembersTable)
          .set(values)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId),
              eq(workspaceMembersTable.id, id)
            )
          )
          .returning()
          .execute(),
    });

    return WorkspaceMemberRepository.of({
      // The Workspace middleware verified the acting membership, so a missing row is a defect.
      getActingWorkspaceMember: getActingWorkspaceMember().pipe(
        Effect.orDie,
        Effect.withSpan("WorkspaceMemberRepository.getActingWorkspaceMember")
      ),
      getById: Effect.fn("WorkspaceMemberRepository.getById")(
        function* (workspaceMemberId) {
          return yield* findWorkspaceMember(workspaceMemberId).pipe(
            Effect.orDie,
            Effect.flatMap(
              Effect.fromOption(
                () => new WorkspaceMemberNotFoundError({ workspaceMemberId })
              )
            )
          );
        }
      ),
      listActive: listActiveWorkspaceMembers().pipe(
        Effect.orDie,
        Effect.withSpan("WorkspaceMemberRepository.listActive")
      ),
      update: Effect.fn("WorkspaceMemberRepository.update")(
        function* (workspaceMember) {
          return yield* updateWorkspaceMember({
            id: workspaceMember.id,
            values: workspaceMemberValues(workspaceMember),
          }).pipe(Effect.orDie);
        }
      ),
    });
  })
);
