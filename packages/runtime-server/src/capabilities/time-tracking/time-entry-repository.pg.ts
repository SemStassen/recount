import { Database, timeEntriesTable } from "@recount/db";
import { TimeEntryNotFoundError } from "@recount/domain/time-tracking";
import {
  TimeEntryRepository,
  TimeEntryRow,
} from "@recount/domain/time-tracking/ports";
import {
  TimeEntryId,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import { and, eq, isNull } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const timeEntryRepositoryPgLayer = Layer.effect(
  TimeEntryRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const workspaceActor = yield* WorkspaceActor;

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
              eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .limit(1)
          .for("update")
          .execute(),
    });

    const findActiveTimer = SqlSchema.findOneOption({
      Request: WorkspaceMemberId,
      Result: TimeEntryRow,
      execute: (workspaceMemberId) =>
        database.drizzle
          .select()
          .from(timeEntriesTable)
          .where(
            and(
              eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
              eq(timeEntriesTable.workspaceMemberId, workspaceMemberId),
              isNull(timeEntriesTable.stoppedAt)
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
          .values({
            ...timeEntry,
            workspaceId: workspaceActor.workspaceId,
          })
          .returning()
          .execute(),
    });

    const updateTimeEntry = SqlSchema.findOneOption({
      Request: Schema.Struct({
        id: TimeEntryRow.fields.id,
        workspaceMemberId: TimeEntryRow.fields.workspaceMemberId,
        values: Schema.Struct({
          projectId: TimeEntryRow.fields.projectId,
          activityId: TimeEntryRow.fields.activityId,
          startedAt: TimeEntryRow.fields.startedAt,
          stoppedAt: TimeEntryRow.fields.stoppedAt,
        }),
      }),
      Result: TimeEntryRow,
      execute: ({ id, workspaceMemberId, values }) =>
        database.drizzle
          .update(timeEntriesTable)
          .set(values)
          .where(
            and(
              eq(timeEntriesTable.id, id),
              eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
              eq(timeEntriesTable.workspaceMemberId, workspaceMemberId)
            )
          )
          .returning()
          .execute(),
    });

    const deleteTimeEntry = SqlSchema.findOneOption({
      Request: TimeEntryRow,
      Result: TimeEntryRow,
      execute: (timeEntry) =>
        database.drizzle
          .delete(timeEntriesTable)
          .where(
            and(
              eq(timeEntriesTable.id, timeEntry.id),
              eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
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
        return yield* insertTimeEntry(timeEntry).pipe(Effect.orDie);
      }),
      update: Effect.fn("TimeEntryRepository.update")(function* (timeEntry) {
        return yield* updateTimeEntry({
          id: timeEntry.id,
          workspaceMemberId: timeEntry.workspaceMemberId,
          values: timeEntry,
        }).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () => new TimeEntryNotFoundError({ timeEntryId: timeEntry.id })
            )
          )
        );
      }),
      delete: Effect.fn("TimeEntryRepository.delete")(function* (timeEntry) {
        return yield* deleteTimeEntry(timeEntry).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              () => new TimeEntryNotFoundError({ timeEntryId: timeEntry.id })
            )
          )
        );
      }),
      findActiveTimer: Effect.fn("TimeEntryRepository.findActiveTimer")(
        function* (workspaceMemberId) {
          return yield* findActiveTimer(workspaceMemberId).pipe(Effect.orDie);
        }
      ),
      findByIdForUpdate: Effect.fn("TimeEntryRepository.findByIdForUpdate")(
        function* (timeEntryId) {
          return yield* findTimeEntryById(timeEntryId).pipe(Effect.orDie);
        }
      ),
    });
  })
);
