import { assert, describe, expect, it } from "@effect/vitest";
import {
  Database,
  clientsTable,
  usersTable,
  workspaceMembersTable,
} from "@recount/db";
import { Transaction, WorkspaceActor } from "@recount/kernel";
import { Cause, Effect, Exit } from "effect";

import { seedUser } from "../../seed/user.ts";
import { seedWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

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
        const sharedUser = yield* seedUser();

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
      }).pipe(Effect.provide(pgliteRuntimeTestLayer));

      return Effect.gen(function* () {
        yield* probe;
        yield* probe;
      });
    }
  );

  it.effect(
    "fails a test that runs transactions at the same time on PGlite",
    () =>
      Effect.gen(function* () {
        const transaction = yield* Transaction;

        const nested = yield* Effect.exit(
          transaction.run(transaction.run(Effect.void))
        );

        const concurrent = yield* Effect.exit(
          Effect.all(
            [
              transaction.run(Effect.yieldNow),
              transaction.run(Effect.yieldNow),
            ],
            { concurrency: "unbounded" }
          )
        );

        expect(Exit.isSuccess(nested)).toBe(true);
        expect(
          Exit.isFailure(concurrent) && Cause.hasDies(concurrent.cause)
        ).toBe(true);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
