import { Database, workspaceMembersTable } from "@recount/db";
import {
  WorkspaceMember,
  WorkspaceMemberNotFoundError,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberRepository } from "@recount/domain/workspace-member/ports";
import { WorkspaceActor, WorkspaceMemberId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const WorkspaceMemberRepositoryPgLayer = Layer.effect(
  WorkspaceMemberRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const actor = yield* WorkspaceActor;

    const getById = SqlSchema.findOneOption({
      Request: WorkspaceMemberId,
      Result: WorkspaceMember,
      execute: (id) =>
        database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, actor.workspaceId),
              eq(workspaceMembersTable.id, id)
            )
          )
          .limit(1)
          .for("update")
          .execute(),
    });

    const update = SqlSchema.findOneOption({
      Request: Schema.Struct({
        id: WorkspaceMemberId,
        username: WorkspaceMember.fields.username,
      }),
      Result: WorkspaceMember,
      execute: ({ id, username }) =>
        database.drizzle
          .update(workspaceMembersTable)
          .set({ username })
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, actor.workspaceId),
              eq(workspaceMembersTable.id, id)
            )
          )
          .returning()
          .execute(),
    });

    return WorkspaceMemberRepository.of({
      getById: Effect.fn("WorkspaceMemberRepository.getById")(function* (id) {
        return yield* getById(id).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () => new WorkspaceMemberNotFoundError({ workspaceMemberId: id })
            )
          )
        );
      }),
      update: Effect.fn("WorkspaceMemberRepository.update")(function* (member) {
        return yield* update(member).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () =>
                new WorkspaceMemberNotFoundError({
                  workspaceMemberId: member.id,
                })
            )
          )
        );
      }),
    });
  })
);
