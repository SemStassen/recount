import { describe, expect, expectTypeOf, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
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

        for (const nonOwner of [otherMember, adminMember]) {
          yield* Effect.gen(function* () {
            const commandDispatcher = yield* CommandDispatcher;
            const timeTrackingQueries = yield* TimeTrackingQueries;
            expect(yield* timeTrackingQueries.findActiveTimer).toStrictEqual(
              Option.none()
            );
            expect(
              yield* commandDispatcher
                .dispatch(
                  StopTimerCommand.make({ input: { id: timerId, stoppedAt } })
                )
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
            expect(
              yield* commandDispatcher
                .dispatch(
                  DeleteTimeEntryCommand.make({ input: { id: timerId } })
                )
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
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

        for (const nonOwner of [otherMember, adminMember]) {
          yield* Effect.gen(function* () {
            const commandDispatcher = yield* CommandDispatcher;
            expect(
              yield* commandDispatcher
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
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
            expect(
              yield* commandDispatcher
                .dispatch(
                  DeleteTimeEntryCommand.make({ input: { id: completed.id } })
                )
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
          }).pipe(asMember(nonOwner));
        }

        yield* Effect.gen(function* () {
          const timeTrackingQueries = yield* TimeTrackingQueries;
          const commandDispatcher = yield* CommandDispatcher;
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([
            completed,
          ]);
          expect(yield* timeTrackingQueries.findActiveTimer).toStrictEqual(
            Option.none()
          );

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
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([
            updated,
          ]);
          yield* commandDispatcher.dispatch(
            DeleteTimeEntryCommand.make({ input: { id: completed.id } })
          );
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([]);
        }).pipe(asMember(timerOwner));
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
