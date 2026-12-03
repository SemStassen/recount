import { Database, timeEntriesTable } from "@recount/db";
import {
  isInTimeEntryScope,
  TimeEntryNotFoundError,
  timeEntryScope,
} from "@recount/domain/time-entry";
import { TimeEntryRepository } from "@recount/domain/time-entry/ports";
import {
  AuthorizationError,
  TimeEntryId,
  WorkspaceActor,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { TimeEntryRow } from "./time-entry-row.ts";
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
      Request: TimeEntryRow,
      Result: TimeEntryRow,
      execute: (timeEntry) =>
        database.drizzle
          .update(timeEntriesTable)
          .set(timeEntry)
          .where(
            and(
              eq(timeEntriesTable.id, timeEntry.id),
              eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
              timeEntriesInScope(scope)
            )
          )
          .returning()
          .execute(),
    });

    const deleteTimeEntry = SqlSchema.void({
      Request: TimeEntryId,
      execute: (id) =>
        database.drizzle
          .delete(timeEntriesTable)
          .where(
            and(
              eq(timeEntriesTable.id, id),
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
            permission: "timeEntries:writeAll",
          });
        }

        return yield* insertTimeEntry(timeEntry).pipe(Effect.orDie);
      }),
      update: Effect.fn("TimeEntryRepository.update")(function* (timeEntry) {
        if (!isInTimeEntryScope(scope, timeEntry)) {
          return yield* Effect.die(
            new Error("A Time Entry update left the actor's scope.")
          );
        }

        return yield* updateTimeEntry(timeEntry).pipe(Effect.orDie);
      }),
      delete: Effect.fn("TimeEntryRepository.delete")(function* (timeEntry) {
        return yield* deleteTimeEntry(timeEntry.id).pipe(Effect.orDie);
      }),
    });
  })
);
