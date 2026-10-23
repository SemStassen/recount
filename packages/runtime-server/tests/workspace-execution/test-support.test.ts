import { assert, describe, expect, it } from "@effect/vitest";
import {
  Database,
  clientsTable,
  usersTable,
  workspaceMembersTable,
} from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import { Effect } from "effect";

import { asMember, RuntimeTestLayer } from "../harness/runtime.ts";
import { seedUser } from "../seed/user.ts";
import { seedWorkspaceMember } from "../seed/workspace-member.ts";
import { seedWorkspace } from "../seed/workspace.ts";

describe("runtime test harness", () => {
  it.effect(
    "acquires fresh storage per provide, with the selected actor matching what was seeded",
    () => {
      const probe = Effect.gen(function* () {
        const database = yield* Database;

        expect(
          yield* database.drizzle.select().from(clientsTable).execute()
        ).toStrictEqual([]);

        const workspace = yield* seedWorkspace();
        const otherWorkspace = yield* seedWorkspace();
        const user = yield* seedUser();
        const member = yield* seedWorkspaceMember({ workspace, user });

        const otherMember = yield* seedWorkspaceMember({
          workspace: otherWorkspace,
          user,
          role: "admin",
        });

        expect(yield* WorkspaceActor.pipe(asMember(otherMember))).toStrictEqual(
          otherMember.actor
        );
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
          .values({ workspaceId: workspace.id, name: "Should not leak" })
          .execute();
      }).pipe(Effect.provide(RuntimeTestLayer));

      return Effect.gen(function* () {
        yield* probe;
        yield* probe;
      });
    }
  );
});
