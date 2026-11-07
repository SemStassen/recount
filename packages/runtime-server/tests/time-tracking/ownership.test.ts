import { describe, expect, expectTypeOf, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
  CreateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  StartTimerCommand,
  TimeEntryNotFoundError,
  StopTimerCommand,
  UpdateCompletedTimeEntryCommand,
} from "@recount/domain/time-tracking";
import {
  AuthorizationError,
  generateUuid,
  TimeEntryId,
  WorkspaceActor,
} from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, DateTime, Effect, Option } from "effect";

import { CommandDispatcher } from "#sync";

import { seedCompletedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
import {
  asMember,
  dispatchAs,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "@recount/runtime-server/RequestLabel"
) {}

const startedAt = DateTime.makeUnsafe("2026-10-09T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-09T10:00:00Z");

describe("time-tracking ownership in one Workspace", () => {
  it.effect(
    "rebinds the same read to each actor without losing shared storage or extra requirements",
    () => {
      const read = Effect.gen(function* () {
        const timeTrackingQueries = yield* TimeTrackingQueries;

        return {
          actor: yield* WorkspaceActor,
          label: yield* RequestLabel,
          entries: yield* timeTrackingQueries.listTimeEntries,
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

        const entry = yield* seedCompletedTimeEntry({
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
    "hides the entry from other Members, refuses their writes, and lets the owning Member stop, edit, and delete",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const timerOwner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const otherMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const timerId = TimeEntryId.make(generateUuid());

        yield* dispatchAs(timerOwner)(
          StartTimerCommand.make({
            input: {
              id: timerId,
              projectId: null,
              activityId: null,
              startedAt,
            },
          })
        );

        for (const nonOwner of [otherMember]) {
          yield* Effect.gen(function* () {
            const commandDispatcher = yield* CommandDispatcher;
            const timeTrackingQueries = yield* TimeTrackingQueries;
            const activeTimer = yield* timeTrackingQueries.findActiveTimer;
            expect(activeTimer).toStrictEqual(Option.none());

            const stopError = yield* commandDispatcher
              .dispatch(
                StopTimerCommand.make({ input: { id: timerId, stoppedAt } })
              )
              .pipe(Effect.flip);

            expect(stopError).toBeInstanceOf(TimeEntryNotFoundError);

            const deleteError = yield* commandDispatcher
              .dispatch(DeleteTimeEntryCommand.make({ input: { id: timerId } }))
              .pipe(Effect.flip);

            expect(deleteError).toBeInstanceOf(TimeEntryNotFoundError);
          }).pipe(asMember(nonOwner));
        }

        yield* dispatchAs(timerOwner)(
          StopTimerCommand.make({ input: { id: timerId, stoppedAt } })
        );

        const completed = yield* TimeTrackingQueries.pipe(
          Effect.flatMap((timeTrackingQueries) =>
            timeTrackingQueries.getTimeEntry(timerId)
          ),
          asMember(timerOwner)
        );

        expect(completed.id).toBe(timerId);
        expect(completed.workspaceMemberId).toBe(timerOwner.member.id);

        for (const nonOwner of [otherMember]) {
          yield* Effect.gen(function* () {
            const commandDispatcher = yield* CommandDispatcher;
            const timeTrackingQueries = yield* TimeTrackingQueries;

            const readError = yield* timeTrackingQueries
              .getTimeEntry(completed.id)
              .pipe(Effect.flip);

            expect(readError).toBeInstanceOf(TimeEntryNotFoundError);

            const updateError = yield* commandDispatcher
              .dispatch(
                UpdateCompletedTimeEntryCommand.make({
                  input: {
                    id: completed.id,
                    patch: {
                      stoppedAt: startedAt,
                    },
                  },
                })
              )
              .pipe(Effect.flip);

            expect(updateError).toBeInstanceOf(TimeEntryNotFoundError);

            const deleteError = yield* commandDispatcher
              .dispatch(
                DeleteTimeEntryCommand.make({ input: { id: completed.id } })
              )
              .pipe(Effect.flip);

            expect(deleteError).toBeInstanceOf(TimeEntryNotFoundError);
          }).pipe(asMember(nonOwner));
        }

        yield* Effect.gen(function* () {
          const timeTrackingQueries = yield* TimeTrackingQueries;
          const commandDispatcher = yield* CommandDispatcher;
          const timeEntries = yield* timeTrackingQueries.listTimeEntries;
          expect(timeEntries).toStrictEqual([completed]);
          const activeTimer = yield* timeTrackingQueries.findActiveTimer;
          expect(activeTimer).toStrictEqual(Option.none());

          yield* commandDispatcher.dispatch(
            UpdateCompletedTimeEntryCommand.make({
              input: {
                id: completed.id,
                patch: {
                  stoppedAt: startedAt,
                },
              },
            })
          );

          const updated = yield* timeTrackingQueries.getTimeEntry(completed.id);

          expect(updated.id).toBe(completed.id);
          expect(updated.stoppedAt).toStrictEqual(startedAt);
          const entriesAfterUpdate = yield* timeTrackingQueries.listTimeEntries;
          expect(entriesAfterUpdate).toStrictEqual([updated]);
          yield* commandDispatcher.dispatch(
            DeleteTimeEntryCommand.make({ input: { id: completed.id } })
          );
          const entriesAfterDelete = yield* timeTrackingQueries.listTimeEntries;
          expect(entriesAfterDelete).toStrictEqual([]);
        }).pipe(asMember(timerOwner));
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "lets an admin read, stop, edit, and delete another Member's entries, and create one for them",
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

        const timerId = TimeEntryId.make(generateUuid());

        yield* dispatchAs(member)(
          StartTimerCommand.make({
            input: {
              id: timerId,
              projectId: null,
              activityId: null,
              startedAt,
            },
          })
        );

        const createdId = TimeEntryId.make(generateUuid());

        yield* Effect.gen(function* () {
          const commandDispatcher = yield* CommandDispatcher;
          const timeTrackingQueries = yield* TimeTrackingQueries;

          // The admin's own running Timer stays theirs alone.
          const activeTimer = yield* timeTrackingQueries.findActiveTimer;
          expect(activeTimer).toStrictEqual(Option.none());

          yield* commandDispatcher.dispatch(
            StopTimerCommand.make({ input: { id: timerId, stoppedAt } })
          );

          const stopped = yield* timeTrackingQueries.getTimeEntry(timerId);
          expect(stopped.workspaceMemberId).toBe(member.member.id);

          yield* commandDispatcher.dispatch(
            UpdateCompletedTimeEntryCommand.make({
              input: { id: timerId, patch: { stoppedAt: startedAt } },
            })
          );

          const updated = yield* timeTrackingQueries.getTimeEntry(timerId);
          expect(updated.stoppedAt).toStrictEqual(startedAt);
          expect(updated.workspaceMemberId).toBe(member.member.id);

          yield* commandDispatcher.dispatch(
            DeleteTimeEntryCommand.make({ input: { id: timerId } })
          );

          yield* commandDispatcher.dispatch(
            CreateCompletedTimeEntryCommand.make({
              input: {
                id: createdId,
                workspaceMemberId: member.member.id,
                startedAt,
                stoppedAt,
              },
            })
          );

          // An admin's own timesheet lists only their own entries.
          const adminEntries = yield* timeTrackingQueries.listTimeEntries;
          expect(adminEntries).toStrictEqual([]);
        }).pipe(asMember(admin));

        const memberEntries = yield* TimeTrackingQueries.pipe(
          Effect.flatMap(
            (timeTrackingQueries) => timeTrackingQueries.listTimeEntries
          ),
          asMember(member)
        );

        expect(memberEntries.map((entry) => entry.id)).toStrictEqual([
          createdId,
        ]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses a Member creating an entry for another Member", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const otherMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const error = yield* dispatchAs(member)(
        CreateCompletedTimeEntryCommand.make({
          input: {
            workspaceMemberId: otherMember.member.id,
            startedAt,
            stoppedAt,
          },
        })
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new AuthorizationError({ permission: "manageTimeEntries" })
      );

      const otherEntries = yield* TimeTrackingQueries.pipe(
        Effect.flatMap(
          (timeTrackingQueries) => timeTrackingQueries.listTimeEntries
        ),
        asMember(otherMember)
      );

      expect(otherEntries).toStrictEqual([]);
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

      yield* seedCompletedTimeEntry({ member, startedAt, stoppedAt });

      const exit = yield* database.drizzle
        .delete(workspaceMembersTable)
        .where(eq(workspaceMembersTable.id, member.member.id))
        .execute()
        .pipe(Effect.exit);

      expect(exit._tag).toBe("Failure");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
