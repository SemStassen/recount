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
        const transaction = yield* Transaction;

        const rows = yield* database.drizzle
          .select()
          .from(clientsTable)
          .execute();

        expect(rows).toStrictEqual([]);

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

        const actor = yield* WorkspaceActor.pipe(
          asMember(secondWorkspaceMembership)
        );

        expect(actor).toStrictEqual(secondWorkspaceMembership.actor);

        const users = yield* database.drizzle
          .select({
            id: usersTable.id,
            fullName: usersTable.fullName,
            email: usersTable.email,
          })
          .from(usersTable)
          .execute();

        expect(users).toStrictEqual([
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

        yield* transaction.withTransaction(firstWorkspace.id)(
          database.drizzle
            .insert(clientsTable)
            .values({ workspaceId: firstWorkspace.id, name: "Should not leak" })
            .execute()
        );
      }).pipe(Effect.provide(pgliteRuntimeTestLayer));

      return Effect.gen(function* () {
        yield* probe;
        yield* probe;
      });
    }
  );

  it.effect("fails nested transactions, and concurrent ones on PGlite", () =>
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const workspace = yield* seedWorkspace();
      const withTransaction = transaction.withTransaction(workspace.id);

      const nested = yield* Effect.exit(
        withTransaction(withTransaction(Effect.void))
      );

      const concurrent = yield* Effect.exit(
        Effect.all(
          [withTransaction(Effect.yieldNow), withTransaction(Effect.yieldNow)],
          { concurrency: "unbounded" }
        )
      );

      expect(Exit.isFailure(nested) && Cause.hasDies(nested.cause)).toBe(true);
      expect(
        Exit.isFailure(concurrent) && Cause.hasDies(concurrent.cause)
      ).toBe(true);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "fails a write to Workspace data that does not hold that Workspace's write order",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();
        const otherWorkspace = yield* seedWorkspace();

        const insertClient = database.drizzle
          .insert(clientsTable)
          .values({ workspaceId: workspace.id, name: "Unordered" })
          .execute();

        const outside = yield* Effect.exit(insertClient);

        const otherOrder = yield* Effect.exit(
          transaction.withTransaction(otherWorkspace.id)(insertClient)
        );

        const ownOrder = yield* Effect.exit(
          transaction.withTransaction(workspace.id)(insertClient)
        );

        expect(Exit.isFailure(outside)).toBe(true);
        expect(Exit.isFailure(otherOrder)).toBe(true);
        expect(Exit.isSuccess(ownOrder)).toBe(true);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
