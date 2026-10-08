import { assert, it } from "@effect/vitest";
import { Database, clientsTable, workspaceMembersTable } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import { Effect } from "effect";

import {
  makeWorkspaceFixture,
  makeWorkspaceMemberFixture,
  seedWorkspaceMember,
} from "../fixtures/workspace.ts";
import { workspaceTestLayer } from "../harness/workspace.ts";

it.effect(
  "acquires fresh storage with a persisted identity matching the selected actor",
  () => {
    const workspace = makeWorkspaceFixture({ role: "member" });
    const otherWorkspace = makeWorkspaceFixture({ role: "admin" });
    const otherMember = makeWorkspaceMemberFixture(workspace.workspace.id);
    const layer = workspaceTestLayer(workspace, otherWorkspace);

    const probe = Effect.gen(function* () {
      const database = yield* Database;
      const actor = yield* WorkspaceActor;
      assert.deepStrictEqual(actor, workspace.actor);
      yield* seedWorkspaceMember(otherMember);
      assert.deepStrictEqual(
        yield* database.drizzle.select().from(clientsTable).execute(),
        []
      );

      const members = yield* database.drizzle
        .select({
          workspaceId: workspaceMembersTable.workspaceId,
          workspaceMemberId: workspaceMembersTable.id,
          role: workspaceMembersTable.role,
        })
        .from(workspaceMembersTable)
        .execute();

      assert.sameDeepMembers(members, [
        workspace.actor,
        otherWorkspace.actor,
        otherMember.actor,
      ]);

      yield* database.drizzle
        .insert(clientsTable)
        .values({ workspaceId: actor.workspaceId, name: "Should not leak" })
        .execute();
    }).pipe(Effect.provide(layer));

    return Effect.gen(function* () {
      yield* probe;
      yield* probe;
    });
  }
);
