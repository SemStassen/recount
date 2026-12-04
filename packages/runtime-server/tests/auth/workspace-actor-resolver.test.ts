import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import { Transaction, WorkspaceAccessDeniedError } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect } from "effect";

import { WorkspaceActorResolver } from "#auth";

import {
  seedUserWithWorkspaceMembership,
  seedWorkspaceMember,
} from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

describe(WorkspaceActorResolver, () => {
  it.effect("resolves an active Workspace Member", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const activeMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "admin",
      });

      const actor = yield* WorkspaceActorResolver.pipe(
        Effect.flatMap((resolver) =>
          resolver.resolve({
            userId: activeMember.user.id,
            workspaceId: workspace.id,
          })
        ),
        Effect.provide(WorkspaceActorResolver.layer)
      );

      expect(actor.workspaceId).toBe(workspace.id);
      expect(actor.role).toBe("admin");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses non-members and inactive Workspace Members", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const transaction = yield* Transaction;
      const activeWorkspace = yield* seedWorkspace();
      const otherWorkspace = yield* seedWorkspace();
      const inactiveWorkspace = yield* seedWorkspace();

      const activeMember = yield* seedUserWithWorkspaceMembership({
        workspace: activeWorkspace,
        role: "member",
      });

      const inactiveMember = yield* seedWorkspaceMember({
        workspace: inactiveWorkspace,
        user: activeMember.user,
        role: "member",
      });

      yield* transaction.withTransaction(inactiveWorkspace.id)(
        database.drizzle
          .update(workspaceMembersTable)
          .set({ status: "inactive", role: null })
          .where(
            eq(
              workspaceMembersTable.id,
              inactiveMember.activeWorkspaceMember.id
            )
          )
          .execute()
      );

      const nonMemberError = yield* WorkspaceActorResolver.pipe(
        Effect.flatMap((resolver) =>
          resolver.resolve({
            userId: activeMember.user.id,
            workspaceId: otherWorkspace.id,
          })
        ),
        Effect.provide(WorkspaceActorResolver.layer),
        Effect.flip
      );

      expect(nonMemberError).toStrictEqual(
        new WorkspaceAccessDeniedError({ workspaceId: otherWorkspace.id })
      );

      const inactiveError = yield* WorkspaceActorResolver.pipe(
        Effect.flatMap((resolver) =>
          resolver.resolve({
            userId: activeMember.user.id,
            workspaceId: inactiveWorkspace.id,
          })
        ),
        Effect.provide(WorkspaceActorResolver.layer),
        Effect.flip
      );

      expect(inactiveError).toStrictEqual(
        new WorkspaceAccessDeniedError({ workspaceId: inactiveWorkspace.id })
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
