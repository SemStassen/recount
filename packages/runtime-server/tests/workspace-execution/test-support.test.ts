import { assert, describe, expect, it } from "@effect/vitest";
import {
  Database,
  clientsTable,
  usersTable,
  workspaceMembersTable,
} from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import { Effect } from "effect";

import { makeUserFixture, givenUser } from "../fixtures/user.ts";
import {
  makeWorkspaceActorFixture,
  makeWorkspaceMemberFixture,
  givenWorkspaceMember,
} from "../fixtures/workspace-member.ts";
import { makeWorkspaceFixture, givenWorkspace } from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

describe("runtime test harness", () => {
  it.effect(
    "acquires fresh storage with a persisted identity matching the selected actor",
    () => {
      const workspace = makeWorkspaceFixture();
      const otherWorkspace = makeWorkspaceFixture();
      const user = makeUserFixture();
      const member = makeWorkspaceMemberFixture({ user });
      const otherMember = makeWorkspaceMemberFixture({ user, role: "admin" });
      const actor = makeWorkspaceActorFixture({ workspace, member });

      const otherActor = makeWorkspaceActorFixture({
        workspace: otherWorkspace,
        member: otherMember,
      });

      // Children listed before their parents still seed in dependency order.
      const harness = makeRuntimeTestHarness({
        given: [
          givenWorkspaceMember({ workspace, member }),
          givenWorkspaceMember({
            workspace: otherWorkspace,
            member: otherMember,
          }),
          givenWorkspace(otherWorkspace),
          givenWorkspace(workspace),
          givenUser(user),
        ],
      });

      const probe = Effect.gen(function* () {
        const database = yield* Database;
        expect(yield* WorkspaceActor).toStrictEqual(otherActor);
        expect(
          yield* database.drizzle
            .select({
              id: usersTable.id,
              fullName: usersTable.fullName,
              email: usersTable.email,
            })
            .from(usersTable)
            .execute()
        ).toStrictEqual([
          { id: user.id, fullName: user.fullName, email: user.email },
        ]);
        expect(
          yield* database.drizzle.select().from(clientsTable).execute()
        ).toStrictEqual([]);

        const members = yield* database.drizzle
          .select({
            workspaceId: workspaceMembersTable.workspaceId,
            workspaceMemberId: workspaceMembersTable.id,
            role: workspaceMembersTable.role,
          })
          .from(workspaceMembersTable)
          .execute();

        assert.sameDeepMembers(members, [actor, otherActor]);

        yield* database.drizzle
          .insert(clientsTable)
          .values({ workspaceId: otherWorkspace.id, name: "Should not leak" })
          .execute();
      }).pipe(harness.asMember(otherMember), Effect.provide(harness.layer));

      return Effect.gen(function* () {
        yield* probe;
        yield* probe;
      });
    }
  );
});
