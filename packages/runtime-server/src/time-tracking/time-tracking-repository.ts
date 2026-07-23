import { RepositoryError, WorkspaceId, WorkspaceMemberId } from "@recount/core";
import { Database, timeRecordTable } from "@recount/db";
import {
  TimeRecord,
  Timer,
  TimeRecordNotFoundError,
  TimeTrackingRepository,
} from "@recount/time-tracking";
import { and, eq, isNull } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { Cause } from "effect";
import { Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { TimeRecordRow } from "./time-record-row";

type TimeTrackingSqlError =
  | Cause.NoSuchElementError
  | EffectDrizzleQueryError
  | Schema.SchemaError;

const mapExistingTimeRecordError =
  (timeRecordId: TimeRecord.Type["id"]) => (error: TimeTrackingSqlError) =>
    error._tag === "NoSuchElementError"
      ? new TimeRecordNotFoundError({ timeRecordId })
      : new RepositoryError({ cause: error });

const mapInsertError = (error: TimeTrackingSqlError) =>
  new RepositoryError({ cause: error });

const mapRepositoryError = (
  error: Exclude<TimeTrackingSqlError, Cause.NoSuchElementError>
) => new RepositoryError({ cause: error });

const wrongVariantError = (expected: "Timer") =>
  new RepositoryError({
    cause: `Expected ${expected} from the Time Record repository`,
  });

const validateOwnership = (
  scope: {
    readonly workspaceId: TimeRecord.Type["workspaceId"];
    readonly workspaceMemberId: TimeRecord.Type["workspaceMemberId"];
  },
  timeRecord: TimeRecord.Type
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
  timeRecord: TimeRecord.Type
): Effect.Effect<Timer.Type, RepositoryError> =>
  TimeRecord.isTimer(timeRecord)
    ? Effect.succeed(timeRecord)
    : Effect.fail(wrongVariantError("Timer"));

const makeTimeTrackingRepository = Effect.gen(function* () {
  const database = yield* Database;

  const getTimeRecord = SqlSchema.findOne({
    Request: Schema.Struct({
      workspaceId: WorkspaceId,
      workspaceMemberId: WorkspaceMemberId,
      timeRecordId: Timer.Schema.fields.id,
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

  const updateTimeRecord = SqlSchema.findOne({
    Request: Schema.Struct({ timeRecord: TimeRecordRow }),
    Result: TimeRecordRow,
    execute: ({ timeRecord }) =>
      database.drizzle
        .update(timeRecordTable)
        .set({
          projectId: timeRecord.projectId,
          startedAt: timeRecord.startedAt,
          stoppedAt: timeRecord.stoppedAt,
        })
        .where(
          and(
            eq(timeRecordTable.id, timeRecord.id),
            eq(timeRecordTable.workspaceId, timeRecord.workspaceId),
            eq(timeRecordTable.workspaceMemberId, timeRecord.workspaceMemberId)
          )
        )
        .returning()
        .execute(),
  });

  const deleteTimeRecord = SqlSchema.findOne({
    Request: Schema.Struct({ timeRecord: TimeRecordRow }),
    Result: TimeRecordRow,
    execute: ({ timeRecord }) =>
      database.drizzle
        .delete(timeRecordTable)
        .where(
          and(
            eq(timeRecordTable.id, timeRecord.id),
            eq(timeRecordTable.workspaceId, timeRecord.workspaceId),
            eq(timeRecordTable.workspaceMemberId, timeRecord.workspaceMemberId)
          )
        )
        .returning()
        .execute(),
  });

  return TimeTrackingRepository.of({
    delete: ({ scope, timeRecord }) =>
      Effect.gen(function* () {
        yield* validateOwnership(scope, timeRecord);
        return yield* deleteTimeRecord({ timeRecord }).pipe(
          Effect.mapError(mapExistingTimeRecordError(timeRecord.id))
        );
      }),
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
    insert: ({ scope, timeRecord }) =>
      Effect.gen(function* () {
        yield* validateOwnership(scope, timeRecord);
        return yield* insertTimeRecord({ timeRecord }).pipe(
          Effect.mapError(mapInsertError)
        );
      }),
    update: ({ scope, timeRecord }) =>
      Effect.gen(function* () {
        yield* validateOwnership(scope, timeRecord);
        return yield* updateTimeRecord({ timeRecord }).pipe(
          Effect.mapError(mapExistingTimeRecordError(timeRecord.id))
        );
      }),
  });
});

export const TimeTrackingRepositoryLayer = Layer.effect(
  TimeTrackingRepository,
  makeTimeTrackingRepository
);
