import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
  WorkspaceMemberOperations,
  WorkspaceMemberPatch,
  WorkspaceMemberNotFoundError,
  WorkspaceMemberUsername,
  UpdateSelfWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberRepository } from "@recount/domain/workspace-member/ports";
import { eq } from "drizzle-orm";
import { Cause, Effect, Exit, Schema } from "effect";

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

      const workspaceMemberOperations = yield* WorkspaceMemberOperations.pipe(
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

      const patch = yield* Schema.decodeEffect(WorkspaceMemberPatch)({
        username: "  Renamed  ",
      });

      const updated = yield* workspaceMemberOperations.updateSelf(
        UpdateSelfWorkspaceMemberCommand.make({ input: { patch } })
      );

      expect(updated).toMatchObject({
        id: actingMember.member.id,
        username: "Renamed",
        role: "member",
        userId: actingUser.id,
      });
      expect(
        yield* workspaceMemberQueries.getById(actingMember.member.id)
      ).toMatchObject(updated);
      expect(
        yield* workspaceMemberQueries.getById(sameWorkspaceMember.member.id)
      ).toMatchObject({
        username: "Same workspace member",
      });
      expect(
        yield* workspaceMemberOperations.updateSelf(
          UpdateSelfWorkspaceMemberCommand.make({
            input: {
              patch: WorkspaceMemberPatch.make({}),
            },
          })
        )
      ).toStrictEqual(updated);

      const queryError = yield* workspaceMemberQueries
        .getById(otherWorkspaceMembership.member.id)
        .pipe(Effect.flip);

      const readExit = yield* workspaceMemberRepository
        .getById(otherWorkspaceMembership.member.id)
        .pipe(Effect.exit);

      const updateExit = yield* workspaceMemberRepository
        .update({
          ...updated,
          id: otherWorkspaceMembership.member.id,
          username: WorkspaceMemberUsername.make("Blocked"),
        })
        .pipe(Effect.exit);

      expect(queryError).toBeInstanceOf(WorkspaceMemberNotFoundError);

      for (const exit of [readExit, updateExit]) {
        expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true);
      }

      const stored = yield* database.drizzle
        .select()
        .from(workspaceMembersTable)
        .execute();

      expect(
        stored.find((row) => row.id === otherWorkspaceMembership.member.id)
          ?.username
      ).toBe("Other workspace membership");

      // A membership may disappear after middleware resolves the actor.
      yield* database.drizzle
        .delete(workspaceMembersTable)
        .where(eq(workspaceMembersTable.id, actingMember.member.id))
        .execute();
      expect(
        yield* workspaceMemberQueries
          .getById(actingMember.member.id)
          .pipe(Effect.flip)
      ).toBeInstanceOf(WorkspaceMemberNotFoundError);

      const updateSelfExit = yield* workspaceMemberOperations
        .updateSelf(UpdateSelfWorkspaceMemberCommand.make({ input: { patch } }))
        .pipe(Effect.exit);

      expect(
        Exit.isFailure(updateSelfExit) && Cause.hasDies(updateSelfExit.cause)
      ).toBe(true);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
