import { Database, timeEntriesTable } from "@recount/db";
import {
  RepositoryError,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { WorkspaceContext } from "@recount/protocol";
import type { TimeEntry, Timer } from "@recount/time-tracking";
import {
  isTimer,
  TimeEntryNotFoundError,
  TimeEntryRepository,
} from "@recount/time-tracking";
import { and, eq, isNull } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapFindOneErrors, mapSqlSchemaErrors } from "../sql-errors.ts";
import { TimeEntryRow } from "./time-entry-row.ts";

const wrongVariantError = (expected: "Timer") =>
  new RepositoryError.Unexpected({
    cause: `Expected ${expected} from the Time Record repository`,
  });

const expectTimer = (
  timeEntry: TimeEntry
): Effect.Effect<Timer, RepositoryError.Unexpected> =>
  isTimer(timeEntry)
    ? Effect.succeed(timeEntry)
    : Effect.fail(wrongVariantError("Timer"));

export const TimeEntryRepositoryLayer = Layer.effect(
  TimeEntryRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const workspaceContext = yield* WorkspaceContext;

    const findTimeEntryById = SqlSchema.findOneOption({
      Request: TimeEntryId,
      Result: TimeEntryRow,
      execute: (timeEntryId) =>
        database.drizzle
          .select()
          .from(timeEntriesTable)
          .where(
            and(
              eq(timeEntriesTable.id, timeEntryId),
              eq(timeEntriesTable.workspaceId, workspaceContext.workspace.id)
            )
          )
          .limit(1)
          .for("update")
          .execute(),
    });

    const findTimer = SqlSchema.findOneOption({
      Request: WorkspaceMemberId,
      Result: TimeEntryRow,
      execute: (workspaceMemberId) =>
        database.drizzle
          .select()
          .from(timeEntriesTable)
          .where(
            and(
              eq(timeEntriesTable.workspaceId, workspaceContext.workspace.id),
              eq(timeEntriesTable.workspaceMemberId, workspaceMemberId),
              isNull(timeEntriesTable.stoppedAt)
            )
          )
          .limit(1)
          .for("update")
          .execute(),
    });

    const insertTimeEntry = SqlSchema.findOne({
      Request: TimeEntryRow,
      Result: TimeEntryRow,
      execute: (timeRecord) =>
        database.drizzle
          .insert(timeEntriesTable)
          .values({
            ...timeRecord,
            workspaceId: workspaceContext.workspace.id,
          })
          .returning()
          .execute(),
    });

    const updateTimeEntry = SqlSchema.findOne({
      Request: TimeEntryRow,
      Result: TimeEntryRow,
      execute: (timeEntry) =>
        database.drizzle
          .update(timeEntriesTable)
          .set({
            projectId: timeEntry.projectId,
            startedAt: timeEntry.startedAt,
            stoppedAt: timeEntry.stoppedAt,
          })
          .where(
            and(
              eq(timeEntriesTable.id, timeEntry.id),
              eq(timeEntriesTable.workspaceId, workspaceContext.workspace.id),
              eq(
                timeEntriesTable.workspaceMemberId,
                timeEntry.workspaceMemberId
              )
            )
          )
          .returning()
          .execute(),
    });

    const deleteTimeEntry = SqlSchema.findOne({
      Request: TimeEntryRow,
      Result: TimeEntryRow,
      execute: (timeEntry) =>
        database.drizzle
          .delete(timeEntriesTable)
          .where(
            and(
              eq(timeEntriesTable.id, timeEntry.id),
              eq(timeEntriesTable.workspaceId, workspaceContext.workspace.id),
              eq(
                timeEntriesTable.workspaceMemberId,
                timeEntry.workspaceMemberId
              )
            )
          )
          .returning()
          .execute(),
    });

    return TimeEntryRepository.of({
      insert: Effect.fn("TimeEntryRepository.insert")(function* (timeEntry) {
        return yield* insertTimeEntry(timeEntry).pipe(
          mapFindOneErrors({
            onEmptyResult: (e) => new RepositoryError.Unexpected({ cause: e }),
          })
        );
      }),
      update: Effect.fn("TimeEntryRepository.update")(function* (timeEntry) {
        return yield* updateTimeEntry(timeEntry).pipe(
          mapFindOneErrors({
            onEmptyResult: () =>
              new TimeEntryNotFoundError({ timeEntryId: timeEntry.id }),
          })
        );
      }),
      delete: Effect.fn("TimeEntryRepository.delete")(function* (timeEntry) {
        return yield* deleteTimeEntry(timeEntry).pipe(
          mapFindOneErrors({
            onEmptyResult: () =>
              new TimeEntryNotFoundError({ timeEntryId: timeEntry.id }),
          })
        );
      }),
      findTimer: Effect.fn("TimeEntryRepository.findTimer")(
        function* (workspaceMemberId) {
          return yield* findTimer(workspaceMemberId).pipe(
            mapSqlSchemaErrors,
            Effect.flatMap(
              Option.match({
                onNone: () => Effect.succeed(Option.none()),
                onSome: (timeEntry) =>
                  expectTimer(timeEntry).pipe(
                    Effect.map((timer) => Option.some(timer))
                  ),
              })
            )
          );
        }
      ),
      findById: Effect.fn("TimeEntryRepository.findById")(
        function* (timeEntryId) {
          return yield* findTimeEntryById(timeEntryId).pipe(mapSqlSchemaErrors);
        }
      ),
    });
  })
);
