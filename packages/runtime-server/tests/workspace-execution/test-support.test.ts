import { assert, expect, it } from "@effect/vitest";
import {
  Database,
  clientsTable,
  usersTable,
  workspaceMembersTable,
} from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import { WorkspaceActor } from "@recount/kernel";
import { Effect, Layer } from "effect";

import {
  makeWorkspaceFixture,
  makeUserFixture,
  makeWorkspaceMemberFixture,
} from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

it.effect(
  "acquires fresh storage with a persisted identity matching the selected actor",
  () => {
    const workspace = makeWorkspaceFixture();
    const otherWorkspace = makeWorkspaceFixture();
    const user = makeUserFixture();
    const member = makeWorkspaceMemberFixture({ workspace, user });

    const otherMember = makeWorkspaceMemberFixture({
      workspace: otherWorkspace,
      user,
      role: "admin",
    });

    const harness = makeRuntimeTestHarness({
      database: pgliteDatabaseLayer,
      workspaces: [
        { workspace: otherWorkspace, members: [otherMember] },
        { workspace, members: [member] },
      ],
      services: Layer.empty,
    });

    const probe = Effect.gen(function* () {
      const database = yield* Database;
      const actor = yield* WorkspaceActor;
      expect(actor).toStrictEqual(otherMember.actor);
      expect(
        yield* database.drizzle
          .select({
            id: usersTable.id,
            fullName: usersTable.fullName,
            email: usersTable.email,
          })
          .from(usersTable)
          .execute()
      ).toStrictEqual([user]);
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

      assert.sameDeepMembers(members, [member.actor, otherMember.actor]);

      yield* database.drizzle
        .insert(clientsTable)
        .values({ workspaceId: actor.workspaceId, name: "Should not leak" })
        .execute();
    }).pipe(harness.as(otherMember), Effect.provide(harness.layer));

    return Effect.gen(function* () {
      yield* probe;
      yield* probe;
    });
  }
);
