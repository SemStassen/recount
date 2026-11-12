import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  TimeEntryNotFoundError,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import {
  AuthorizationError,
  generateUuid,
  TimeEntryId,
  Transaction,
} from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Cause, DateTime, Effect, Exit } from "effect";

import { CommandDispatcher } from "#sync";

import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeEntryQueries } from "../../src/capabilities/time-entry/time-entry-queries.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const startedAt = DateTime.makeUnsafe("2026-10-09T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-09T10:00:00Z");

const day = {
  start: DateTime.makeUnsafe("2026-10-09T00:00:00Z"),
  end: DateTime.makeUnsafe("2026-10-10T00:00:00Z"),
};

describe("Time Entry ownership in one Workspace", () => {
  it.effect(
    "hides the entry from other Members, refuses their writes and creates for the owner, and lets the owning Member edit and delete",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const entryOwner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const otherMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const entry = yield* seedTimeEntry({
          member: entryOwner,
          startedAt,
          stoppedAt,
        });

        yield* Effect.gen(function* () {
          const commandDispatcher = yield* CommandDispatcher;
          const timeEntryQueries = yield* TimeEntryQueries;

          const readError = yield* timeEntryQueries
            .getById(entry.id)
            .pipe(Effect.flip);

          expect(readError).toBeInstanceOf(TimeEntryNotFoundError);

          const updateError = yield* commandDispatcher
            .dispatch(
              UpdateTimeEntryCommand.make({
                input: { id: entry.id, patch: { stoppedAt: startedAt } },
              })
            )
            .pipe(Effect.flip);

          expect(updateError).toBeInstanceOf(TimeEntryNotFoundError);

          const deleteError = yield* commandDispatcher
            .dispatch(DeleteTimeEntryCommand.make({ input: { id: entry.id } }))
            .pipe(Effect.flip);

          expect(deleteError).toBeInstanceOf(TimeEntryNotFoundError);

          const createError = yield* commandDispatcher
            .dispatch(
              CreateTimeEntryCommand.make({
                input: {
                  workspaceMemberId: entryOwner.activeWorkspaceMember.id,
                  startedAt,
                  stoppedAt,
                },
              })
            )
            .pipe(Effect.flip);

          expect(createError).toStrictEqual(
            new AuthorizationError({ permission: "manageTimeEntries" })
          );
        }).pipe(asMember(otherMember));

        yield* Effect.gen(function* () {
          const timeEntryQueries = yield* TimeEntryQueries;
          const commandDispatcher = yield* CommandDispatcher;
          const timeEntries = yield* timeEntryQueries.list(day);
          expect(timeEntries).toStrictEqual([entry]);

          yield* commandDispatcher.dispatch(
            UpdateTimeEntryCommand.make({
              input: { id: entry.id, patch: { stoppedAt: startedAt } },
            })
          );

          const updated = yield* timeEntryQueries.getById(entry.id);

          expect(updated.id).toBe(entry.id);
          expect(updated.stoppedAt).toStrictEqual(startedAt);

          const entriesAfterUpdate = yield* timeEntryQueries.list(day);

          expect(entriesAfterUpdate).toStrictEqual([updated]);
          yield* commandDispatcher.dispatch(
            DeleteTimeEntryCommand.make({ input: { id: entry.id } })
          );

          const entriesAfterDelete = yield* timeEntryQueries.list(day);

          expect(entriesAfterDelete).toStrictEqual([]);
        }).pipe(asMember(entryOwner));
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "lets an admin read, edit, and delete another Member's entries, and create one for them",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const admin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const memberEntry = yield* seedTimeEntry({
          member,
          startedAt,
          stoppedAt,
        });

        const createdId = TimeEntryId.make(generateUuid());

        yield* Effect.gen(function* () {
          const commandDispatcher = yield* CommandDispatcher;
          const timeEntryQueries = yield* TimeEntryQueries;

          const read = yield* timeEntryQueries.getById(memberEntry.id);
          expect(read).toStrictEqual(memberEntry);

          yield* commandDispatcher.dispatch(
            UpdateTimeEntryCommand.make({
              input: { id: memberEntry.id, patch: { stoppedAt: startedAt } },
            })
          );

          const updated = yield* timeEntryQueries.getById(memberEntry.id);

          expect(updated.stoppedAt).toStrictEqual(startedAt);
          expect(updated.workspaceMemberId).toBe(
            member.activeWorkspaceMember.id
          );

          yield* commandDispatcher.dispatch(
            DeleteTimeEntryCommand.make({ input: { id: memberEntry.id } })
          );

          yield* commandDispatcher.dispatch(
            CreateTimeEntryCommand.make({
              input: {
                id: createdId,
                workspaceMemberId: member.activeWorkspaceMember.id,
                startedAt,
                stoppedAt,
              },
            })
          );

          // An admin's own timesheet lists only their own entries.
          const adminEntries = yield* timeEntryQueries.list(day);
          expect(adminEntries).toStrictEqual([]);
        }).pipe(asMember(admin));

        const memberEntries = yield* TimeEntryQueries.pipe(
          Effect.flatMap((timeEntryQueries) => timeEntryQueries.list(day)),
          asMember(member)
        );

        expect(memberEntries.map((entry) => entry.id)).toStrictEqual([
          createdId,
        ]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses to delete a member who has time entries", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const transaction = yield* Transaction;
      const workspace = yield* seedWorkspace();

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      yield* seedTimeEntry({ member, startedAt, stoppedAt });

      const exit = yield* transaction
        .withTransaction(member.actor.workspaceId)(
          database.drizzle
            .delete(workspaceMembersTable)
            .where(
              eq(workspaceMembersTable.id, member.activeWorkspaceMember.id)
            )
            .execute()
        )
        .pipe(Effect.exit);

      expect(Exit.isFailure(exit) && Cause.pretty(exit.cause)).toContain(
        "ConstraintError"
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
