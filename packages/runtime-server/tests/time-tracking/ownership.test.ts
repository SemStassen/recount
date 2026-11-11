import { describe, expect, expectTypeOf, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  TimeEntryNotFoundError,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-tracking";
import {
  AuthorizationError,
  generateUuid,
  TimeEntryId,
  WorkspaceActor,
} from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, DateTime, Effect } from "effect";

import { CommandDispatcher } from "#sync";

import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "@recount/runtime-server/RequestLabel"
) {}

const startedAt = DateTime.makeUnsafe("2026-10-09T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-09T10:00:00Z");

const day = {
  start: DateTime.makeUnsafe("2026-10-09T00:00:00Z"),
  end: DateTime.makeUnsafe("2026-10-10T00:00:00Z"),
};

describe("time-tracking ownership in one Workspace", () => {
  it.effect(
    "rebinds the same read to each actor without losing shared storage or extra requirements",
    () => {
      const read = Effect.gen(function* () {
        const timeTrackingQueries = yield* TimeTrackingQueries;

        return {
          actor: yield* WorkspaceActor,
          label: yield* RequestLabel,
          entries: yield* timeTrackingQueries.listTimeEntries(day),
        };
      });

      return Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const memberWithEntry = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const memberWithoutEntry = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const asMemberWithEntry = asMember(memberWithEntry);
        const memberWithoutEntryRead = read.pipe(asMember(memberWithoutEntry));
        expectTypeOf<
          Extract<Effect.Services<typeof memberWithoutEntryRead>, RequestLabel>
        >().toEqualTypeOf<RequestLabel>();
        expectTypeOf<
          Extract<
            Effect.Services<typeof memberWithoutEntryRead>,
            WorkspaceActor | TimeTrackingQueries
          >
        >().toEqualTypeOf<never>();
        expectTypeOf<
          Extract<Effect.Services<typeof memberWithoutEntryRead>, Database>
        >().toEqualTypeOf<Database>();

        const entry = yield* seedTimeEntry({
          member: memberWithEntry,
          startedAt,
          stoppedAt,
        });

        const memberWithEntryRead = read.pipe(asMemberWithEntry);

        const expectedMemberWithEntryRead = {
          actor: memberWithEntry.actor,
          label: "request",
          entries: [entry],
        };

        const firstRead = yield* memberWithEntryRead;
        expect(firstRead).toStrictEqual(expectedMemberWithEntryRead);

        const results = yield* Effect.all(
          [memberWithEntryRead, memberWithoutEntryRead],
          {
            concurrency: "unbounded",
          }
        );

        expect(results).toStrictEqual([
          expectedMemberWithEntryRead,
          {
            actor: memberWithoutEntry.actor,
            label: "request",
            entries: [],
          },
        ]);
        const withoutEntryRead = yield* memberWithoutEntryRead;
        expect(withoutEntryRead).toStrictEqual({
          actor: memberWithoutEntry.actor,
          label: "request",
          entries: [],
        });
        const laterRead = yield* memberWithEntryRead;
        expect(laterRead).toStrictEqual(expectedMemberWithEntryRead);
      }).pipe(
        Effect.provideService(RequestLabel, "request"),
        Effect.provide(pgliteRuntimeTestLayer)
      );
    }
  );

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
          const timeTrackingQueries = yield* TimeTrackingQueries;

          const readError = yield* timeTrackingQueries
            .getTimeEntry(entry.id)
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
          const timeTrackingQueries = yield* TimeTrackingQueries;
          const commandDispatcher = yield* CommandDispatcher;
          const timeEntries = yield* timeTrackingQueries.listTimeEntries(day);
          expect(timeEntries).toStrictEqual([entry]);

          yield* commandDispatcher.dispatch(
            UpdateTimeEntryCommand.make({
              input: { id: entry.id, patch: { stoppedAt: startedAt } },
            })
          );

          const updated = yield* timeTrackingQueries.getTimeEntry(entry.id);

          expect(updated.id).toBe(entry.id);
          expect(updated.stoppedAt).toStrictEqual(startedAt);

          const entriesAfterUpdate =
            yield* timeTrackingQueries.listTimeEntries(day);

          expect(entriesAfterUpdate).toStrictEqual([updated]);
          yield* commandDispatcher.dispatch(
            DeleteTimeEntryCommand.make({ input: { id: entry.id } })
          );

          const entriesAfterDelete =
            yield* timeTrackingQueries.listTimeEntries(day);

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
          const timeTrackingQueries = yield* TimeTrackingQueries;

          const read = yield* timeTrackingQueries.getTimeEntry(memberEntry.id);
          expect(read).toStrictEqual(memberEntry);

          yield* commandDispatcher.dispatch(
            UpdateTimeEntryCommand.make({
              input: { id: memberEntry.id, patch: { stoppedAt: startedAt } },
            })
          );

          const updated = yield* timeTrackingQueries.getTimeEntry(
            memberEntry.id
          );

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
          const adminEntries = yield* timeTrackingQueries.listTimeEntries(day);
          expect(adminEntries).toStrictEqual([]);
        }).pipe(asMember(admin));

        const memberEntries = yield* TimeTrackingQueries.pipe(
          Effect.flatMap((timeTrackingQueries) =>
            timeTrackingQueries.listTimeEntries(day)
          ),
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
      const workspace = yield* seedWorkspace();

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      yield* seedTimeEntry({ member, startedAt, stoppedAt });

      const exit = yield* database.drizzle
        .delete(workspaceMembersTable)
        .where(eq(workspaceMembersTable.id, member.activeWorkspaceMember.id))
        .execute()
        .pipe(Effect.exit);

      expect(exit._tag).toBe("Failure");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
