import { RepositoryError, WorkspaceId, WorkspaceMemberId } from "@recount/core";
import { Database, timeRecordTable } from "@recount/db";
import {
  TimeEntry,
  Timer,
  TimerAlreadyRunningError,
  TimeRecord,
  TimeRecordAlreadyExistsError,
  TimeRecordNotFoundError,
  TimeTrackingRepository,
} from "@recount/time-tracking";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { Cause } from "effect";
import { Effect, Option, Schema } from "effect";
import { SqlError, SqlSchema } from "effect/unstable/sql";

import { TimeEntryRowPatch, TimeRecordRow } from "./time-record-row";

const PRIMARY_KEY_CONSTRAINT = "time_record_pkey";
const RUNNING_TIMER_CONSTRAINT = "time_record_one_running_timer_per_member";

type TimeTrackingSqlError =
  | Cause.NoSuchElementError
  | EffectDrizzleQueryError
  | Schema.SchemaError;

const constraintFromCause = (cause: unknown): string | undefined => {
  if (
    typeof cause !== "object" ||
    cause === null ||
    !("constraint" in cause) ||
    typeof cause.constraint !== "string"
  ) {
    return undefined;
  }

  const constraint = cause.constraint.trim();
  return constraint.length > 0 ? constraint : undefined;
};

const uniqueConstraint = (error: TimeTrackingSqlError): string | undefined => {
  if (
    error._tag !== "EffectDrizzleQueryError" ||
    !SqlError.isSqlError(error.cause) ||
    error.cause.reason._tag !== "UniqueViolation"
  ) {
    return undefined;
  }

  const { reason } = error.cause;
  return reason.constraint === "unknown"
    ? constraintFromCause(reason.cause)
    : reason.constraint;
};

const mapExistingTimeRecordError =
  (timeRecordId: TimeRecord["id"]) => (error: TimeTrackingSqlError) =>
    error._tag === "NoSuchElementError"
      ? new TimeRecordNotFoundError({ timeRecordId })
      : new RepositoryError({ cause: error });

const mapInsertError =
  (params: { readonly timeRecordId: TimeRecord["id"] }) =>
  (error: TimeTrackingSqlError) => {
    const constraint = uniqueConstraint(error);
    if (constraint === PRIMARY_KEY_CONSTRAINT) {
      return new TimeRecordAlreadyExistsError({
        timeRecordId: params.timeRecordId,
      });
    }
    return new RepositoryError({ cause: error });
  };

const mapTimerInsertError =
  (params: {
    readonly timeRecordId: TimeRecord["id"];
    readonly workspaceMemberId: TimeRecord["workspaceMemberId"];
  }) =>
  (error: TimeTrackingSqlError) =>
    uniqueConstraint(error) === RUNNING_TIMER_CONSTRAINT
      ? new TimerAlreadyRunningError({
          workspaceMemberId: params.workspaceMemberId,
        })
      : mapInsertError(params)(error);

const mapRepositoryError = (
  error: Exclude<TimeTrackingSqlError, Cause.NoSuchElementError>
) => new RepositoryError({ cause: error });

const wrongVariantError = (expected: "TimeEntry" | "Timer") =>
  new RepositoryError({
    cause: `Expected ${expected} from the Time Record repository`,
  });

const validateOwnership = (
  scope: {
    readonly workspaceId: TimeRecord["workspaceId"];
    readonly workspaceMemberId: TimeRecord["workspaceMemberId"];
  },
  timeRecord: TimeRecord
) =>
  timeRecord.workspaceId === scope.workspaceId &&
  timeRecord.workspaceMemberId === scope.workspaceMemberId
    ? Effect.void
    : Effect.fail(
        new RepositoryError({
          cause:
            "Time Record does not belong to the current Workspace and Workspace Member",
        })
      );

const expectTimer = (
  timeRecord: TimeRecord
): Effect.Effect<Timer, RepositoryError> =>
  TimeRecord.isTimer(timeRecord)
    ? Effect.succeed(timeRecord)
    : Effect.fail(wrongVariantError("Timer"));

const expectTimeEntry = (
  timeRecord: TimeRecord
): Effect.Effect<TimeEntry, RepositoryError> =>
  TimeRecord.isTimeEntry(timeRecord)
    ? Effect.succeed(timeRecord)
    : Effect.fail(wrongVariantError("TimeEntry"));

export const makeTimeTrackingRepository = Effect.gen(function* () {
  const database = yield* Database;

  const getTimeRecord = SqlSchema.findOne({
    Request: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceMemberId: WorkspaceMemberId,
      timeRecordId: Timer.fields.id,
    }),
    Result: TimeRecordRow,
    execute: ({ workspaceId, workspaceMemberId, timeRecordId }) =>
      database.drizzle
        .select()
        .from(timeRecordTable)
        .where(
          and(
            eq(timeRecordTable.id, timeRecordId),
            eq(timeRecordTable.workspaceId, workspaceId),
            eq(timeRecordTable.workspaceMemberId, workspaceMemberId)
          )
        )
        .limit(1)
        .for("update")
        .execute(),
  });

  const findTimer = SqlSchema.findOneOption({
    Request: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceMemberId: WorkspaceMemberId,
    }),
    Result: TimeRecordRow,
    execute: ({ workspaceId, workspaceMemberId }) =>
      database.drizzle
        .select()
        .from(timeRecordTable)
        .where(
          and(
            eq(timeRecordTable.workspaceId, workspaceId),
            eq(timeRecordTable.workspaceMemberId, workspaceMemberId),
            isNull(timeRecordTable.stoppedAt)
          )
        )
        .limit(1)
        .for("update")
        .execute(),
  });

  const insertTimeRecord = SqlSchema.findOne({
    Request: Schema.Struct({ timeRecord: TimeRecordRow }),
    Result: TimeRecordRow,
    execute: ({ timeRecord }) =>
      database.drizzle
        .insert(timeRecordTable)
        .values(timeRecord)
        .returning()
        .execute(),
  });

  const stopTimer = SqlSchema.findOne({
    Request: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceMemberId: WorkspaceMemberId,
      timeRecordId: Timer.fields.id,
      stoppedAt: Schema.DateTimeUtcFromDate,
    }),
    Result: TimeRecordRow,
    execute: ({ workspaceId, workspaceMemberId, timeRecordId, stoppedAt }) =>
      database.drizzle
        .update(timeRecordTable)
        .set({ stoppedAt })
        .where(
          and(
            eq(timeRecordTable.id, timeRecordId),
            eq(timeRecordTable.workspaceId, workspaceId),
            eq(timeRecordTable.workspaceMemberId, workspaceMemberId),
            isNull(timeRecordTable.stoppedAt)
          )
        )
        .returning()
        .execute(),
  });

  const updateTimeEntry = SqlSchema.findOne({
    Request: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceMemberId: WorkspaceMemberId,
      timeRecordId: TimeEntry.fields.id,
      patch: TimeEntryRowPatch,
    }),
    Result: TimeRecordRow,
    execute: ({ workspaceId, workspaceMemberId, timeRecordId, patch }) =>
      database.drizzle
        .update(timeRecordTable)
        .set(patch)
        .where(
          and(
            eq(timeRecordTable.id, timeRecordId),
            eq(timeRecordTable.workspaceId, workspaceId),
            eq(timeRecordTable.workspaceMemberId, workspaceMemberId),
            isNotNull(timeRecordTable.stoppedAt)
          )
        )
        .returning()
        .execute(),
  });

  const deleteTimeEntry = SqlSchema.findOne({
    Request: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceMemberId: WorkspaceMemberId,
      timeRecordId: TimeEntry.fields.id,
    }),
    Result: TimeRecordRow,
    execute: ({ workspaceId, workspaceMemberId, timeRecordId }) =>
      database.drizzle
        .delete(timeRecordTable)
        .where(
          and(
            eq(timeRecordTable.id, timeRecordId),
            eq(timeRecordTable.workspaceId, workspaceId),
            eq(timeRecordTable.workspaceMemberId, workspaceMemberId),
            isNotNull(timeRecordTable.stoppedAt)
          )
        )
        .returning()
        .execute(),
  });

  return TimeTrackingRepository.of({
    deleteTimeEntry: ({ scope, timeRecordId }) => {
      const { workspaceId, workspaceMemberId } = scope;
      return deleteTimeEntry({
        workspaceId,
        workspaceMemberId,
        timeRecordId,
      }).pipe(
        Effect.catchTag("NoSuchElementError", () =>
          getTimeRecord({ workspaceId, workspaceMemberId, timeRecordId })
        ),
        Effect.mapError(mapExistingTimeRecordError(timeRecordId)),
        Effect.flatMap(expectTimeEntry)
      );
    },
    findTimer: ({ scope }) => {
      const { workspaceId, workspaceMemberId } = scope;
      return findTimer({ workspaceId, workspaceMemberId }).pipe(
        Effect.mapError(mapRepositoryError),
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.succeed(Option.none()),
            onSome: (timeRecord) =>
              expectTimer(timeRecord).pipe(
                Effect.map((timer) => Option.some(timer))
              ),
          })
        )
      );
    },
    get: ({ scope, timeRecordId }) => {
      const { workspaceId, workspaceMemberId } = scope;
      return getTimeRecord({
        workspaceId,
        workspaceMemberId,
        timeRecordId,
      }).pipe(Effect.mapError(mapExistingTimeRecordError(timeRecordId)));
    },
    insertTimer: ({ scope, timer }) =>
      Effect.gen(function* () {
        yield* validateOwnership(scope, timer);
        return yield* insertTimeRecord({ timeRecord: timer }).pipe(
          Effect.mapError(
            mapTimerInsertError({
              timeRecordId: timer.id,
              workspaceMemberId: scope.workspaceMemberId,
            })
          ),
          Effect.flatMap(expectTimer)
        );
      }),
    insertTimeEntry: ({ scope, timeEntry }) =>
      Effect.gen(function* () {
        yield* validateOwnership(scope, timeEntry);
        return yield* insertTimeRecord({ timeRecord: timeEntry }).pipe(
          Effect.mapError(
            mapInsertError({
              timeRecordId: timeEntry.id,
            })
          ),
          Effect.flatMap(expectTimeEntry)
        );
      }),
    stopTimer: ({ scope, timeEntry }) => {
      const { workspaceId, workspaceMemberId } = scope;
      const { id: timeRecordId, stoppedAt } = timeEntry;
      return stopTimer({
        workspaceId,
        workspaceMemberId,
        timeRecordId,
        stoppedAt,
      }).pipe(
        Effect.catchTag("NoSuchElementError", () =>
          getTimeRecord({ workspaceId, workspaceMemberId, timeRecordId })
        ),
        Effect.mapError(mapExistingTimeRecordError(timeRecordId)),
        Effect.flatMap(expectTimeEntry)
      );
    },
    updateTimeEntry: ({ scope, timeRecordId, patch }) => {
      const { workspaceId, workspaceMemberId } = scope;
      return updateTimeEntry({
        workspaceId,
        workspaceMemberId,
        timeRecordId,
        patch,
      }).pipe(
        Effect.mapError(mapExistingTimeRecordError(timeRecordId)),
        Effect.flatMap(expectTimeEntry)
      );
    },
  });
});
