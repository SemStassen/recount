import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  TimeEntryNotFoundError,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import { TimeEntryRepository } from "@recount/domain/time-entry/ports";
import { WorkspaceMemberNotFoundError } from "@recount/domain/workspace-member";
import {
  AuthorizationError,
  generateUuid,
  TimeEntryId,
  Transaction,
  WorkspaceMemberId,
} from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Cause, DateTime, Effect, Exit } from "effect";

import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeEntryQueries } from "../../src/capabilities/time-entry/time-entry-queries.ts";
import { timeEntryRepositoryPgLayer } from "../../src/capabilities/time-entry/time-entry-repository.pg.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
  dispatchAsWorkspaceMember,
} from "../harness/runtime.ts";

const startedAt = DateTime.makeUnsafe("2026-10-09T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-09T10:00:00Z");

const zeroLength = { start: startedAt, end: startedAt };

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

        const otherWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const entry = yield* seedTimeEntry({
          workspaceMember: entryOwner,
          interval: { start: startedAt, end: stoppedAt },
        });

        yield* Effect.gen(function* () {
          const dispatch = dispatchAsWorkspaceMember(otherWorkspaceMember);
          const timeEntryQueries = yield* TimeEntryQueries;
          const visibleEntries = yield* timeEntryQueries.list(day);
          expect(visibleEntries).toStrictEqual([]);

          const updateError = yield* dispatch(
            UpdateTimeEntryCommand.make({
              timeEntryId: entry.id,
              patch: { interval: zeroLength },
            })
          ).pipe(Effect.flip);

          expect(updateError).toBeInstanceOf(TimeEntryNotFoundError);

          const deleteError = yield* dispatch(
            DeleteTimeEntryCommand.make({ timeEntryId: entry.id })
          ).pipe(Effect.flip);

          expect(deleteError).toBeInstanceOf(TimeEntryNotFoundError);

          const createError = yield* dispatch(
            CreateTimeEntryCommand.make({
              workspaceMemberId: entryOwner.activeWorkspaceMember.id,
              interval: { start: startedAt, end: stoppedAt },
            })
          ).pipe(Effect.flip);

          expect(createError).toStrictEqual(
            new AuthorizationError({ permission: "time-entry:write-all" })
          );
        }).pipe(asWorkspaceMember(otherWorkspaceMember));

        yield* Effect.gen(function* () {
          const timeEntryQueries = yield* TimeEntryQueries;
          const dispatch = dispatchAsWorkspaceMember(entryOwner);
          const timeEntries = yield* timeEntryQueries.list(day);
          expect(timeEntries).toStrictEqual([entry]);

          yield* dispatch(
            UpdateTimeEntryCommand.make({
              timeEntryId: entry.id,
              patch: { interval: zeroLength },
            })
          );

          const entriesAfterUpdate = yield* timeEntryQueries.list(day);

          expect(entriesAfterUpdate).toStrictEqual([
            { ...entry, interval: zeroLength },
          ]);
          yield* dispatch(
            DeleteTimeEntryCommand.make({ timeEntryId: entry.id })
          );

          const entriesAfterDelete = yield* timeEntryQueries.list(day);

          expect(entriesAfterDelete).toStrictEqual([]);
        }).pipe(asWorkspaceMember(entryOwner));
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "lets an admin edit and delete another Workspace Member's entries, and create one for them",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const admin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const workspaceMemberEntry = yield* seedTimeEntry({
          workspaceMember,
          interval: { start: startedAt, end: stoppedAt },
        });

        const createdId = TimeEntryId.make(generateUuid());

        const listAsWorkspaceMember = TimeEntryQueries.pipe(
          Effect.flatMap((timeEntryQueries) => timeEntryQueries.list(day)),
          asWorkspaceMember(workspaceMember)
        );

        yield* Effect.gen(function* () {
          const dispatch = dispatchAsWorkspaceMember(admin);
          const timeEntryQueries = yield* TimeEntryQueries;

          yield* dispatch(
            UpdateTimeEntryCommand.make({
              timeEntryId: workspaceMemberEntry.id,
              patch: { interval: zeroLength },
            })
          );

          const entriesAfterUpdate = yield* listAsWorkspaceMember;

          expect(entriesAfterUpdate).toStrictEqual([
            { ...workspaceMemberEntry, interval: zeroLength },
          ]);

          yield* dispatch(
            DeleteTimeEntryCommand.make({
              timeEntryId: workspaceMemberEntry.id,
            })
          );

          yield* dispatch(
            CreateTimeEntryCommand.make({
              timeEntryId: createdId,
              workspaceMemberId: workspaceMember.activeWorkspaceMember.id,
              interval: { start: startedAt, end: stoppedAt },
            })
          );

          // An admin's own timesheet lists only their own entries.
          const adminEntries = yield* timeEntryQueries.list(day);
          expect(adminEntries).toStrictEqual([]);
        }).pipe(asWorkspaceMember(admin));

        const workspaceMemberEntries = yield* listAsWorkspaceMember;

        expect(workspaceMemberEntries.map((entry) => entry.id)).toStrictEqual([
          createdId,
        ]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses an entry for a Workspace Member that does not exist", () =>
    Effect.gen(function* () {
      const admin = yield* seedUserWithWorkspaceMembership({
        workspace: yield* seedWorkspace(),
        role: "admin",
      });

      const missingWorkspaceMemberId = WorkspaceMemberId.make(generateUuid());

      const error = yield* dispatchAsWorkspaceMember(admin)(
        CreateTimeEntryCommand.make({
          workspaceMemberId: missingWorkspaceMemberId,
          interval: { start: startedAt, end: stoppedAt },
        })
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new WorkspaceMemberNotFoundError({
          workspaceMemberId: missingWorkspaceMemberId,
        })
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "refuses an update that moves a Workspace Member's entry to another Workspace Member",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const entryOwner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const otherWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const entry = yield* seedTimeEntry({
          workspaceMember: entryOwner,
          interval: { start: startedAt, end: stoppedAt },
        });

        const transaction = yield* Transaction;

        const updateExit = yield* Effect.gen(function* () {
          const timeEntryRepository = yield* TimeEntryRepository;

          return yield* timeEntryRepository.update({
            ...entry,
            workspaceMemberId: otherWorkspaceMember.activeWorkspaceMember.id,
          });
        }).pipe(
          transaction.withTransaction(workspace.id),
          Effect.provide(timeEntryRepositoryPgLayer),
          asWorkspaceMember(entryOwner),
          Effect.exit
        );

        expect(
          Exit.isFailure(updateExit) && Cause.hasDies(updateExit.cause)
        ).toBe(true);

        const entries = yield* TimeEntryQueries.pipe(
          Effect.flatMap((timeEntryQueries) => timeEntryQueries.list(day)),
          asWorkspaceMember(entryOwner)
        );

        expect(entries).toStrictEqual([entry]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses to delete a Workspace Member who has time entries", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const transaction = yield* Transaction;
      const workspace = yield* seedWorkspace();

      const workspaceMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      yield* seedTimeEntry({
        workspaceMember,
        interval: { start: startedAt, end: stoppedAt },
      });

      const exit = yield* transaction
        .withTransaction(workspaceMember.actor.workspaceId)(
          database.drizzle
            .delete(workspaceMembersTable)
            .where(
              eq(
                workspaceMembersTable.id,
                workspaceMember.activeWorkspaceMember.id
              )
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
