import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
  WorkspaceMemberUsername,
  UpdateSelfWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberRepository } from "@recount/domain/workspace-member/ports";
import { Cause, Effect, Exit, Schema } from "effect";

import { seedUser } from "../../seed/user.ts";
import { seedWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { WorkspaceMemberQueries } from "../../src/capabilities/workspace-member/workspace-member-queries.ts";
import { workspaceMemberRepositoryPgLayer } from "../../src/capabilities/workspace-member/workspace-member-repository.pg.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
  dispatchAsWorkspaceMember,
} from "../harness/runtime.ts";

describe("updating one's own Workspace membership", () => {
  it.effect("updates self while preserving Workspace isolation", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const otherWorkspace = yield* seedWorkspace();
      const actingUser = yield* seedUser();

      const selfWorkspaceMember = yield* seedWorkspaceMember({
        workspace,
        user: actingUser,
        username: "Original",
        role: "member",
      });

      const sameWorkspaceMember = yield* seedWorkspaceMember({
        user: yield* seedUser(),
        workspace,
        username: "Same workspace member",
        role: "member",
      });

      const otherWorkspaceMembership = yield* seedWorkspaceMember({
        workspace: otherWorkspace,
        user: actingUser,
        username: "Other workspace membership",
        role: "member",
      });

      const dispatch = dispatchAsWorkspaceMember(selfWorkspaceMember);

      const workspaceMemberQueries = yield* WorkspaceMemberQueries.pipe(
        asWorkspaceMember(selfWorkspaceMember)
      );

      // The repository is checked directly as well as through the operations.
      const workspaceMemberRepository = yield* WorkspaceMemberRepository.pipe(
        Effect.provide(workspaceMemberRepositoryPgLayer),
        asWorkspaceMember(selfWorkspaceMember)
      );

      const database = yield* Database;

      yield* dispatch(
        UpdateSelfWorkspaceMemberCommand.make({
          patch: {
            username: yield* Schema.decodeEffect(WorkspaceMemberUsername)(
              "  Renamed  "
            ),
          },
        })
      );

      const updated = yield* workspaceMemberRepository.getSelf;

      expect(updated).toMatchObject({
        id: selfWorkspaceMember.activeWorkspaceMember.id,
        username: "Renamed",
        role: "member",
        userId: actingUser.id,
      });

      const workspaceMembers = yield* workspaceMemberQueries.list;

      expect(
        workspaceMembers.find(
          (workspaceMember) =>
            workspaceMember.id === selfWorkspaceMember.activeWorkspaceMember.id
        )
      ).toMatchObject(updated);

      expect(
        workspaceMembers.find(
          (workspaceMember) =>
            workspaceMember.id === sameWorkspaceMember.activeWorkspaceMember.id
        )
      ).toMatchObject({ username: "Same workspace member" });

      expect(
        workspaceMembers.map((workspaceMember) => workspaceMember.id)
      ).not.toContain(otherWorkspaceMembership.activeWorkspaceMember.id);
      yield* dispatch(
        UpdateSelfWorkspaceMemberCommand.make({
          patch: {},
        })
      );

      const storedWorkspaceMember = yield* workspaceMemberRepository.getSelf;

      expect(storedWorkspaceMember).toStrictEqual(updated);

      const updateExit = yield* workspaceMemberRepository
        .update({
          ...updated,
          id: otherWorkspaceMembership.activeWorkspaceMember.id,
          username: WorkspaceMemberUsername.make("Blocked"),
        })
        .pipe(Effect.exit);

      expect(
        Exit.isFailure(updateExit) && Cause.hasDies(updateExit.cause)
      ).toBe(true);

      const stored = yield* database.drizzle
        .select()
        .from(workspaceMembersTable)
        .execute();

      expect(
        stored.find(
          (row) => row.id === otherWorkspaceMembership.activeWorkspaceMember.id
        )?.username
      ).toBe("Other workspace membership");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
