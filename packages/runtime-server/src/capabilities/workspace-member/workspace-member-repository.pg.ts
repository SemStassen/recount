import { Database, workspaceMembersTable } from "@recount/db";
import {
  ActiveWorkspaceMember,
  WorkspaceMember,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberRepository } from "@recount/domain/workspace-member/ports";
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
      Request: WorkspaceMember,
      Result: WorkspaceMember,
      execute: (workspaceMember) =>
        database.drizzle
          .update(workspaceMembersTable)
          .set(workspaceMember)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceActor.workspaceId),
              eq(workspaceMembersTable.id, workspaceMember.id)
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
      update: Effect.fn("WorkspaceMemberRepository.update")(function* <
        Member extends WorkspaceMember,
      >(workspaceMember: Member) {
        yield* updateWorkspaceMember(workspaceMember).pipe(Effect.orDie);

        // The update sets every column, so the stored Member is the one given, in its variant.
        return workspaceMember;
      }),
    });
  })
);
