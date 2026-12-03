import { Database, workspaceMembersTable } from "@recount/db";
import { WorkspaceMember } from "@recount/domain/workspace-member";
import { SelfWorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { UserActor, WorkspaceId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

export const selfWorkspaceMemberLookupRepositoryPgLayer = Layer.effect(
  SelfWorkspaceMemberLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const { userId } = yield* UserActor;

    const findWorkspaceMember = SqlSchema.findOneOption({
      Request: WorkspaceId,
      Result: WorkspaceMember,
      execute: (workspaceId) =>
        database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, workspaceId),
              eq(workspaceMembersTable.userId, userId)
            )
          )
          .limit(1)
          .execute(),
    });

    return SelfWorkspaceMemberLookupRepository.of({
      findByWorkspace: Effect.fn(
        "SelfWorkspaceMemberLookupRepository.findByWorkspace"
      )(function* (workspaceId) {
        return yield* findWorkspaceMember(workspaceId).pipe(Effect.orDie);
      }),
    });
  })
);
