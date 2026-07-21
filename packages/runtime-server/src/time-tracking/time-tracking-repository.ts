import { RepositoryError, WorkspaceId, WorkspaceMemberId } from "@recount/core";
import { Database, trackedTimeTable } from "@recount/db";
import {
  TimeEntry,
  Timer,
  TimerAlreadyRunningError,
  TrackedTime,
  TrackedTimeAlreadyExistsError,
  TrackedTimeNotFoundError,
  TimeTrackingRepository,
} from "@recount/time-tracking";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { Cause } from "effect";
import { Effect, Option, Schema } from "effect";
import { SqlError, SqlSchema } from "effect/unstable/sql";

import { TimeEntryRowPatch, TrackedTimeRow } from "./tracked-time-row";

const PRIMARY_KEY_CONSTRAINT = "tracked_time_pkey";
const RUNNING_TIMER_CONSTRAINT = "tracked_time_one_running_timer_per_member";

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

const mapExistingTrackedTimeError =
  (trackedTimeId: TrackedTime["id"]) => (error: TimeTrackingSqlError) =>
    error._tag === "NoSuchElementError"
      ? new TrackedTimeNotFoundError({ trackedTimeId })
      : new RepositoryError({ cause: error });

const mapInsertError =
  (params: { readonly trackedTimeId: TrackedTime["id"] }) =>
  (error: TimeTrackingSqlError) => {
    const constraint = uniqueConstraint(error);
    if (constraint === PRIMARY_KEY_CONSTRAINT) {
      return new TrackedTimeAlreadyExistsError({
        trackedTimeId: params.trackedTimeId,
      });
    }
    return new RepositoryError({ cause: error });
  };

const mapTimerInsertError =
  (params: {
    readonly trackedTimeId: TrackedTime["id"];
    readonly workspaceMemberId: TrackedTime["workspaceMemberId"];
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
    cause: `Expected ${expected} from the Tracked Time repository`,
  });

const validateOwnership = (
  scope: {
    readonly workspaceId: TrackedTime["workspaceId"];
    readonly workspaceMemberId: TrackedTime["workspaceMemberId"];
  },
  trackedTime: TrackedTime
) =>
  trackedTime.workspaceId === scope.workspaceId &&
  trackedTime.workspaceMemberId === scope.workspaceMemberId
    ? Effect.void
    : Effect.fail(
        new RepositoryError({
          cause:
            "Tracked Time does not belong to the current Workspace and Workspace Member",
        })
      );

const expectTimer = (
  trackedTime: TrackedTime
): Effect.Effect<Timer, RepositoryError> =>
  TrackedTime.isTimer(trackedTime)
    ? Effect.succeed(trackedTime)
    : Effect.fail(wrongVariantError("Timer"));

const expectTimeEntry = (
  trackedTime: TrackedTime
): Effect.Effect<TimeEntry, RepositoryError> =>
  TrackedTime.isTimeEntry(trackedTime)
    ? Effect.succeed(trackedTime)
    : Effect.fail(wrongVariantError("TimeEntry"));

export const makeTimeTrackingRepository = Effect.gen(function* () {
  const database = yield* Database;

  const getTrackedTime = SqlSchema.findOne({
    Request: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceMemberId: WorkspaceMemberId,
      trackedTimeId: Timer.fields.id,
    }),
    Result: TrackedTimeRow,
    execute: ({ workspaceId, workspaceMemberId, trackedTimeId }) =>
      database.drizzle
        .select()
        .from(trackedTimeTable)
        .where(
          and(
            eq(trackedTimeTable.id, trackedTimeId),
            eq(trackedTimeTable.workspaceId, workspaceId),
            eq(trackedTimeTable.workspaceMemberId, workspaceMemberId)
          )
        )
        .limit(1)
        .for("update")
        .execute(),
  });

  const findRunningTrackedTime = SqlSchema.findOneOption({
    Request: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceMemberId: WorkspaceMemberId,
    }),
    Result: TrackedTimeRow,
    execute: ({ workspaceId, workspaceMemberId }) =>
      database.drizzle
        .select()
        .from(trackedTimeTable)
        .where(
          and(
            eq(trackedTimeTable.workspaceId, workspaceId),
            eq(trackedTimeTable.workspaceMemberId, workspaceMemberId),
            isNull(trackedTimeTable.stoppedAt)
          )
        )
        .limit(1)
        .for("update")
        .execute(),
  });

  const insertTrackedTime = SqlSchema.findOne({
    Request: Schema.Struct({ trackedTime: TrackedTimeRow }),
    Result: TrackedTimeRow,
    execute: ({ trackedTime }) =>
      database.drizzle
        .insert(trackedTimeTable)
        .values(trackedTime)
        .returning()
        .execute(),
  });

  const completeTimer = SqlSchema.findOne({
    Request: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceMemberId: WorkspaceMemberId,
      trackedTimeId: Timer.fields.id,
      stoppedAt: Schema.DateTimeUtcFromDate,
    }),
    Result: TrackedTimeRow,
    execute: ({ workspaceId, workspaceMemberId, trackedTimeId, stoppedAt }) =>
      database.drizzle
        .update(trackedTimeTable)
        .set({ stoppedAt })
        .where(
          and(
            eq(trackedTimeTable.id, trackedTimeId),
            eq(trackedTimeTable.workspaceId, workspaceId),
            eq(trackedTimeTable.workspaceMemberId, workspaceMemberId),
            isNull(trackedTimeTable.stoppedAt)
          )
        )
        .returning()
        .execute(),
  });

  const updateTimeEntry = SqlSchema.findOne({
    Request: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceMemberId: WorkspaceMemberId,
      trackedTimeId: TimeEntry.fields.id,
      patch: TimeEntryRowPatch,
    }),
    Result: TrackedTimeRow,
    execute: ({ workspaceId, workspaceMemberId, trackedTimeId, patch }) =>
      database.drizzle
        .update(trackedTimeTable)
        .set(patch)
        .where(
          and(
            eq(trackedTimeTable.id, trackedTimeId),
            eq(trackedTimeTable.workspaceId, workspaceId),
            eq(trackedTimeTable.workspaceMemberId, workspaceMemberId),
            isNotNull(trackedTimeTable.stoppedAt)
          )
        )
        .returning()
        .execute(),
  });

  const deleteTimeEntry = SqlSchema.findOne({
    Request: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceMemberId: WorkspaceMemberId,
      trackedTimeId: TimeEntry.fields.id,
    }),
    Result: TrackedTimeRow,
    execute: ({ workspaceId, workspaceMemberId, trackedTimeId }) =>
      database.drizzle
        .delete(trackedTimeTable)
        .where(
          and(
            eq(trackedTimeTable.id, trackedTimeId),
            eq(trackedTimeTable.workspaceId, workspaceId),
            eq(trackedTimeTable.workspaceMemberId, workspaceMemberId),
            isNotNull(trackedTimeTable.stoppedAt)
          )
        )
        .returning()
        .execute(),
  });

  return TimeTrackingRepository.of({
    deleteTimeEntry: ({ scope, trackedTimeId }) => {
      const { workspaceId, workspaceMemberId } = scope;
      return deleteTimeEntry({
        workspaceId,
        workspaceMemberId,
        trackedTimeId,
      }).pipe(
        Effect.catchTag("NoSuchElementError", () =>
          getTrackedTime({ workspaceId, workspaceMemberId, trackedTimeId })
        ),
        Effect.mapError(mapExistingTrackedTimeError(trackedTimeId)),
        Effect.flatMap(expectTimeEntry)
      );
    },
    findRunning: ({ scope }) => {
      const { workspaceId, workspaceMemberId } = scope;
      return findRunningTrackedTime({ workspaceId, workspaceMemberId }).pipe(
        Effect.mapError(mapRepositoryError),
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.succeed(Option.none()),
            onSome: (trackedTime) =>
              expectTimer(trackedTime).pipe(
                Effect.map((timer) => Option.some(timer))
              ),
          })
        )
      );
    },
    get: ({ scope, trackedTimeId }) => {
      const { workspaceId, workspaceMemberId } = scope;
      return getTrackedTime({
        workspaceId,
        workspaceMemberId,
        trackedTimeId,
      }).pipe(Effect.mapError(mapExistingTrackedTimeError(trackedTimeId)));
    },
    insertTimer: ({ scope, timer }) =>
      Effect.gen(function* () {
        yield* validateOwnership(scope, timer);
        return yield* insertTrackedTime({ trackedTime: timer }).pipe(
          Effect.mapError(
            mapTimerInsertError({
              trackedTimeId: timer.id,
              workspaceMemberId: scope.workspaceMemberId,
            })
          ),
          Effect.flatMap(expectTimer)
        );
      }),
    insertTimeEntry: ({ scope, timeEntry }) =>
      Effect.gen(function* () {
        yield* validateOwnership(scope, timeEntry);
        return yield* insertTrackedTime({ trackedTime: timeEntry }).pipe(
          Effect.mapError(
            mapInsertError({
              trackedTimeId: timeEntry.id,
            })
          ),
          Effect.flatMap(expectTimeEntry)
        );
      }),
    completeTimer: ({ scope, timeEntry }) => {
      const { workspaceId, workspaceMemberId } = scope;
      const { id: trackedTimeId, stoppedAt } = timeEntry;
      return completeTimer({
        workspaceId,
        workspaceMemberId,
        trackedTimeId,
        stoppedAt,
      }).pipe(
        Effect.catchTag("NoSuchElementError", () =>
          getTrackedTime({ workspaceId, workspaceMemberId, trackedTimeId })
        ),
        Effect.mapError(mapExistingTrackedTimeError(trackedTimeId)),
        Effect.flatMap(expectTimeEntry)
      );
    },
    updateTimeEntry: ({ scope, trackedTimeId, patch }) => {
      const { workspaceId, workspaceMemberId } = scope;
      return updateTimeEntry({
        workspaceId,
        workspaceMemberId,
        trackedTimeId,
        patch,
      }).pipe(
        Effect.mapError(mapExistingTrackedTimeError(trackedTimeId)),
        Effect.flatMap(expectTimeEntry)
      );
    },
  });
});
