import { assert, describe, expect, expectTypeOf, it } from "@effect/vitest";
import {
  Database,
  clientsTable,
  usersTable,
  workspaceMembersTable,
} from "@recount/db";
import { Transaction, WorkspaceActor } from "@recount/kernel";
import { Cause, Context, DateTime, Effect, Exit } from "effect";

import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUser } from "../../seed/user.ts";
import {
  seedUserWithWorkspaceMembership,
  seedWorkspaceMember,
} from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeEntryQueries } from "../../src/capabilities/time-entry/time-entry-queries.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "@recount/runtime-server/RequestLabel"
) {}

const startedAt = DateTime.makeUnsafe("2026-10-09T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-09T10:00:00Z");

const day = {
  start: DateTime.makeUnsafe("2026-10-09T00:00:00Z"),
  end: DateTime.makeUnsafe("2026-10-10T00:00:00Z"),
};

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
          asWorkspaceMember(secondWorkspaceMembership)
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

        const workspaceMembers = yield* database.drizzle
          .select({
            workspaceId: workspaceMembersTable.workspaceId,
            workspaceMemberId: workspaceMembersTable.id,
            role: workspaceMembersTable.role,
          })
          .from(workspaceMembersTable)
          .execute();

        assert.sameDeepMembers(
          workspaceMembers,
          [firstWorkspaceMembership, secondWorkspaceMembership].map(
            ({ actor: { workspaceId, workspaceMemberId, role } }) => ({
              workspaceId,
              workspaceMemberId,
              role,
            })
          )
        );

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

  it.effect(
    "rebinds the same read to each actor without losing shared storage or extra requirements",
    () => {
      const read = Effect.gen(function* () {
        const timeEntryQueries = yield* TimeEntryQueries;

        return {
          actor: yield* WorkspaceActor,
          label: yield* RequestLabel,
          entries: yield* timeEntryQueries.list(day),
        };
      });

      return Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMemberWithEntry = yield* seedUserWithWorkspaceMembership(
          {
            workspace,
            role: "member",
          }
        );

        const workspaceMemberWithoutEntry =
          yield* seedUserWithWorkspaceMembership({
            workspace,
            role: "member",
          });

        const asWorkspaceMemberWithEntry = asWorkspaceMember(
          workspaceMemberWithEntry
        );

        const workspaceMemberWithoutEntryRead = read.pipe(
          asWorkspaceMember(workspaceMemberWithoutEntry)
        );

        expectTypeOf<
          Extract<
            Effect.Services<typeof workspaceMemberWithoutEntryRead>,
            RequestLabel
          >
        >().toEqualTypeOf<RequestLabel>();
        expectTypeOf<
          Extract<
            Effect.Services<typeof workspaceMemberWithoutEntryRead>,
            WorkspaceActor | TimeEntryQueries
          >
        >().toEqualTypeOf<never>();
        expectTypeOf<
          Extract<
            Effect.Services<typeof workspaceMemberWithoutEntryRead>,
            Database
          >
        >().toEqualTypeOf<Database>();

        const entry = yield* seedTimeEntry({
          workspaceMember: workspaceMemberWithEntry,
          interval: { start: startedAt, end: stoppedAt },
        });

        const workspaceMemberWithEntryRead = read.pipe(
          asWorkspaceMemberWithEntry
        );

        const expectedWorkspaceMemberWithEntryRead = {
          actor: workspaceMemberWithEntry.actor,
          label: "request",
          entries: [entry],
        };

        const firstRead = yield* workspaceMemberWithEntryRead;
        expect(firstRead).toStrictEqual(expectedWorkspaceMemberWithEntryRead);

        const results = yield* Effect.all(
          [workspaceMemberWithEntryRead, workspaceMemberWithoutEntryRead],
          {
            concurrency: "unbounded",
          }
        );

        expect(results).toStrictEqual([
          expectedWorkspaceMemberWithEntryRead,
          {
            actor: workspaceMemberWithoutEntry.actor,
            label: "request",
            entries: [],
          },
        ]);
        const withoutEntryRead = yield* workspaceMemberWithoutEntryRead;
        expect(withoutEntryRead).toStrictEqual({
          actor: workspaceMemberWithoutEntry.actor,
          label: "request",
          entries: [],
        });
        const laterRead = yield* workspaceMemberWithEntryRead;
        expect(laterRead).toStrictEqual(expectedWorkspaceMemberWithEntryRead);
      }).pipe(
        Effect.provideService(RequestLabel, "request"),
        Effect.provide(pgliteRuntimeTestLayer)
      );
    }
  );
});
