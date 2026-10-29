import { describe, expect, expectTypeOf, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
  TimeTrackingOperations,
  DeleteTimeEntryCommand,
  StartTimerCommand,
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

import { seedCompletedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "tests/time-tracking/RequestLabel"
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

        expect(yield* memberWithEntryRead).toStrictEqual(
          expectedMemberWithEntryRead
        );
        expect(
          yield* Effect.all([memberWithEntryRead, memberWithoutEntryRead], {
            concurrency: "unbounded",
          })
        ).toStrictEqual([
          expectedMemberWithEntryRead,
          {
            actor: memberWithoutEntry.actor,
            label: "request",
            entries: [],
          },
        ]);
        expect(yield* memberWithoutEntryRead).toStrictEqual({
          actor: memberWithoutEntry.actor,
          label: "request",
          entries: [],
        });
        expect(yield* memberWithEntryRead).toStrictEqual(
          expectedMemberWithEntryRead
        );
      }).pipe(
        Effect.provideService(RequestLabel, "request"),
        Effect.provide(pgliteRuntimeTestLayer)
      );
    }
  );

  it.effect(
    "denies other Members and admins writes while letting the owning Member stop, edit, and delete",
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

        const adminMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const asTimerOwner = asMember(timerOwner);

        const timer = yield* TimeTrackingOperations.pipe(
          Effect.flatMap((timeTrackingOperations) =>
            timeTrackingOperations.startTimer(
              StartTimerCommand.make({
                input: {
                  id: TimeEntryId.make(generateUuid()),
                  projectId: null,
                  activityId: null,
                  startedAt,
                },
              })
            )
          ),
          asTimerOwner
        );

        for (const nonOwner of [otherMember, adminMember]) {
          yield* Effect.gen(function* () {
            const timeTrackingOperations = yield* TimeTrackingOperations;
            const timeTrackingQueries = yield* TimeTrackingQueries;
            expect(yield* timeTrackingQueries.getActiveTimer).toStrictEqual(
              Option.none()
            );
            expect(
              yield* timeTrackingOperations
                .stopTimer(
                  StopTimerCommand.make({ input: { id: timer.id, stoppedAt } })
                )
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
            expect(
              yield* timeTrackingOperations
                .deleteTimeEntry(
                  DeleteTimeEntryCommand.make({ input: { id: timer.id } })
                )
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
          }).pipe(asMember(nonOwner));
        }

        const completed = yield* TimeTrackingOperations.pipe(
          Effect.flatMap((timeTrackingOperations) =>
            timeTrackingOperations.stopTimer(
              StopTimerCommand.make({ input: { id: timer.id, stoppedAt } })
            )
          ),
          asTimerOwner
        );

        expect(completed.id).toBe(timer.id);
        expect(completed.workspaceMemberId).toBe(timerOwner.member.id);

        for (const nonOwner of [otherMember, adminMember]) {
          yield* Effect.gen(function* () {
            const timeTrackingOperations = yield* TimeTrackingOperations;
            expect(
              yield* timeTrackingOperations
                .updateCompletedTimeEntry(
                  UpdateCompletedTimeEntryCommand.make({
                    input: {
                      id: completed.id,
                      patch: {
                        stoppedAt: startedAt,
                      },
                    },
                  })
                )
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
            expect(
              yield* timeTrackingOperations
                .deleteTimeEntry(
                  DeleteTimeEntryCommand.make({ input: { id: completed.id } })
                )
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
          }).pipe(asMember(nonOwner));
        }

        yield* Effect.gen(function* () {
          const timeTrackingQueries = yield* TimeTrackingQueries;
          const timeTrackingOperations = yield* TimeTrackingOperations;
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([
            completed,
          ]);
          expect(yield* timeTrackingQueries.getActiveTimer).toStrictEqual(
            Option.none()
          );

          const updated =
            yield* timeTrackingOperations.updateCompletedTimeEntry(
              UpdateCompletedTimeEntryCommand.make({
                input: {
                  id: completed.id,
                  patch: {
                    stoppedAt: startedAt,
                  },
                },
              })
            );

          expect(updated.id).toBe(completed.id);
          expect(updated.stoppedAt).toStrictEqual(startedAt);
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([
            updated,
          ]);
          yield* timeTrackingOperations.deleteTimeEntry(
            DeleteTimeEntryCommand.make({ input: { id: completed.id } })
          );
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([]);
        }).pipe(asTimerOwner);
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
