import { Database, timeEntriesTable } from "@recount/db";
import {
  isInTimeEntryScope,
  TimeEntryNotFoundError,
  timeEntryScope,
} from "@recount/domain/time-tracking";
import {
  TimeEntryRepository,
  TimeEntryRow,
  TimeEntryValues,
} from "@recount/domain/time-tracking/ports";
import {
  AuthorizationError,
  TimeEntryId,
  WorkspaceActor,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { timeEntriesInScope } from "./time-entry-scope.sql.ts";

export const timeEntryRepositoryPgLayer = Layer.effect(
  TimeEntryRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const workspaceActor = yield* WorkspaceActor;

    const scope = timeEntryScope(workspaceActor);

    const getTimeEntryById = SqlSchema.findOneOption({
      Request: TimeEntryId,
      Result: TimeEntryRow,
      execute: (timeEntryId) =>
        database.drizzle
          .select()
          .from(timeEntriesTable)
          .where(
            and(
              eq(timeEntriesTable.id, timeEntryId),
              eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
              timeEntriesInScope(scope)
            )
          )
          .limit(1)
          .for("no key update")
          .execute(),
    });

    const insertTimeEntry = SqlSchema.findOne({
      Request: TimeEntryRow,
      Result: TimeEntryRow,
      execute: (timeEntry) =>
        database.drizzle
          .insert(timeEntriesTable)
          .values({ ...timeEntry, workspaceId: workspaceActor.workspaceId })
          .returning()
          .execute(),
    });

    const updateTimeEntry = SqlSchema.findOne({
      Request: Schema.Struct({
        timeEntryId: TimeEntryId,
        values: TimeEntryValues,
      }),
      Result: TimeEntryRow,
      execute: ({ timeEntryId, values }) =>
        database.drizzle
          .update(timeEntriesTable)
          .set(values)
          .where(
            and(
              eq(timeEntriesTable.id, timeEntryId),
              eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
              timeEntriesInScope(scope)
            )
          )
          .returning()
          .execute(),
    });

    const deleteTimeEntry = SqlSchema.void({
      Request: TimeEntryRow,
      execute: (timeEntry) =>
        database.drizzle
          .delete(timeEntriesTable)
          .where(
            and(
              eq(timeEntriesTable.id, timeEntry.id),
              eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
              timeEntriesInScope(scope)
            )
          )
          .execute(),
    });

    return TimeEntryRepository.of({
      getById: Effect.fn("TimeEntryRepository.getById")(
        function* (timeEntryId) {
          return yield* getTimeEntryById(timeEntryId).pipe(
            Effect.orDie,
            Effect.flatMap(
              Effect.fromOption(
                () => new TimeEntryNotFoundError({ timeEntryId })
              )
            )
          );
        }
      ),
      insert: Effect.fn("TimeEntryRepository.insert")(function* (timeEntry) {
        if (!isInTimeEntryScope(scope, timeEntry)) {
          return yield* new AuthorizationError({
            permission: "manageTimeEntries",
          });
        }

        return yield* insertTimeEntry(timeEntry).pipe(Effect.orDie);
      }),
      update: Effect.fn("TimeEntryRepository.update")(function* (timeEntry) {
        return yield* updateTimeEntry({
          timeEntryId: timeEntry.id,
          values: timeEntry,
        }).pipe(Effect.orDie);
      }),
      delete: Effect.fn("TimeEntryRepository.delete")(function* (timeEntry) {
        return yield* deleteTimeEntry(timeEntry).pipe(Effect.orDie);
      }),
    });
  })
);
