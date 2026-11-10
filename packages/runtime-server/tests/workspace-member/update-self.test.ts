import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
  WorkspaceMemberNotFoundError,
  WorkspaceMemberUsername,
  UpdateSelfWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberRepository } from "@recount/domain/workspace-member/ports";
import { Cause, Effect, Exit, Schema } from "effect";

import { CommandDispatcher } from "#sync";

import { seedUser } from "../../seed/user.ts";
import { seedWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { WorkspaceMemberQueries } from "../../src/capabilities/workspace-member/workspace-member-queries.ts";
import { workspaceMemberRepositoryPgLayer } from "../../src/capabilities/workspace-member/workspace-member-repository.pg.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

describe("updating one's own Workspace membership", () => {
  it.effect("updates self while preserving Workspace isolation", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const otherWorkspace = yield* seedWorkspace();
      const actingUser = yield* seedUser();

      const actingMember = yield* seedWorkspaceMember({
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

      const commandDispatcher = yield* CommandDispatcher.pipe(
        asMember(actingMember)
      );

      const workspaceMemberQueries = yield* WorkspaceMemberQueries.pipe(
        asMember(actingMember)
      );

      // The repository is checked directly as well as through the operations.
      const workspaceMemberRepository = yield* WorkspaceMemberRepository.pipe(
        Effect.provide(workspaceMemberRepositoryPgLayer),
        asMember(actingMember)
      );

      const database = yield* Database;

      yield* commandDispatcher.dispatch(
        UpdateSelfWorkspaceMemberCommand.make({
          input: {
            patch: {
              username: yield* Schema.decodeEffect(WorkspaceMemberUsername)(
                "  Renamed  "
              ),
            },
          },
        })
      );

      const updated =
        yield* workspaceMemberRepository.getActingActiveWorkspaceMember;

      expect(updated).toMatchObject({
        id: actingMember.activeWorkspaceMember.id,
        username: "Renamed",
        role: "member",
        userId: actingUser.id,
      });

      const member = yield* workspaceMemberQueries.getById(
        actingMember.activeWorkspaceMember.id
      );

      expect(member).toMatchObject(updated);

      const sameWorkspaceRead = yield* workspaceMemberQueries.getById(
        sameWorkspaceMember.activeWorkspaceMember.id
      );

      expect(sameWorkspaceRead).toMatchObject({
        username: "Same workspace member",
      });
      yield* commandDispatcher.dispatch(
        UpdateSelfWorkspaceMemberCommand.make({
          input: {
            patch: {},
          },
        })
      );

      const storedMember =
        yield* workspaceMemberRepository.getActingActiveWorkspaceMember;

      expect(storedMember).toStrictEqual(updated);

      const queryError = yield* workspaceMemberQueries
        .getById(otherWorkspaceMembership.activeWorkspaceMember.id)
        .pipe(Effect.flip);

      const updateExit = yield* workspaceMemberRepository
        .update({
          ...updated,
          id: otherWorkspaceMembership.activeWorkspaceMember.id,
          username: WorkspaceMemberUsername.make("Blocked"),
        })
        .pipe(Effect.exit);

      expect(queryError).toBeInstanceOf(WorkspaceMemberNotFoundError);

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
