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

        const firstWorkspace = yield* seedWorkspace();
        const secondWorkspace = yield* seedWorkspace();
        const sharedUser = yield* seedUser({ emailVerified: true });

        const firstWorkspaceMembership = yield* seedWorkspaceMember({
          workspace: firstWorkspace,
          user: sharedUser,
          role: "member",
        });

        const secondWorkspaceMembership = yield* seedWorkspaceMember({
          workspace: secondWorkspace,
          user: sharedUser,
          role: "admin",
        });

        expect(
          yield* WorkspaceActor.pipe(asMember(secondWorkspaceMembership))
        ).toStrictEqual(secondWorkspaceMembership.actor);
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
          {
            id: sharedUser.id,
            fullName: sharedUser.fullName,
            email: sharedUser.email,
          },
        ]);

        const members = yield* database.drizzle
          .select({
            workspaceId: workspaceMembersTable.workspaceId,
            workspaceMemberId: workspaceMembersTable.id,
            role: workspaceMembersTable.role,
          })
          .from(workspaceMembersTable)
          .execute();

        assert.sameDeepMembers(members, [
          firstWorkspaceMembership.actor,
          secondWorkspaceMembership.actor,
        ]);

        yield* database.drizzle
          .insert(clientsTable)
          .values({ workspaceId: firstWorkspace.id, name: "Should not leak" })
          .execute();
      }).pipe(Effect.provide(RuntimeTestLayer));

      return Effect.gen(function* () {
        yield* probe;
        yield* probe;
      });
    }
  );
});
