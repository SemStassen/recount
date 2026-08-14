import { Database, timeRecordTable } from "@recount/db";
import { RepositoryError, TimeRecordId } from "@recount/kernel";
import { ProjectNotFoundError } from "@recount/project";
import type { Timer, TimeRecord } from "@recount/time-tracking";
import {
  TimeRecordScope,
  isTimer,
  TimeRecordNotFoundError,
  TimeTrackingRepository,
} from "@recount/time-tracking";
import { and, eq, isNull } from "drizzle-orm";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";
import * as SqlError from "effect/unstable/sql/SqlError";

import { mapFindOneError, mapUnexpectedError } from "../sql-errors.ts";
import { TimeRecordRow } from "./time-record-row.ts";

const projectWorkspaceForeignKey = "time_record_project_workspace_fk";

const isProjectWorkspaceForeignKeyViolation = (error: unknown) => {
  if (
    !(error instanceof EffectDrizzleQueryError) ||
    !SqlError.isSqlError(error.cause) ||
    error.cause.reason._tag !== "ConstraintError"
  ) {
    return false;
  }

  const { cause } = error.cause.reason;
  return (
    typeof cause === "object" &&
    cause !== null &&
    "constraint" in cause &&
    cause.constraint === projectWorkspaceForeignKey
  );
};

const mapProjectReferenceError = (projectId: TimeRecord["projectId"]) =>
  function mapError(error: unknown) {
    return projectId !== null && isProjectWorkspaceForeignKeyViolation(error)
      ? new ProjectNotFoundError({ projectId })
      : mapUnexpectedError(error);
  };

const wrongVariantError = (expected: "Timer") =>
  new RepositoryError.Unexpected({
    cause: `Expected ${expected} from the Time Record repository`,
  });

const validateOwnership = (scope: TimeRecordScope, timeRecord: TimeRecord) =>
  timeRecord.workspaceId === scope.workspaceId &&
  timeRecord.workspaceMemberId === scope.workspaceMemberId
    ? Effect.void
    : Effect.fail(
        new RepositoryError.Unexpected({
          cause:
            "Time Record does not belong to the current Workspace and Workspace Member",
        })
      );

const expectTimer = (
  timeRecord: TimeRecord
): Effect.Effect<Timer, RepositoryError.Unexpected> =>
  isTimer(timeRecord)
    ? Effect.succeed(timeRecord)
    : Effect.fail(wrongVariantError("Timer"));

export const TimeTrackingRepositoryLayer = Layer.effect(
  TimeTrackingRepository,
  Effect.gen(function* () {
    const database = yield* Database;

    const findTimeRecordById = SqlSchema.findOneOption({
      Request: Schema.Struct({
        scope: TimeRecordScope,
        timeRecordId: TimeRecordId,
      }),
      Result: TimeRecordRow,
      execute: ({ scope, timeRecordId }) =>
        database.drizzle
          .select()
          .from(timeRecordTable)
          .where(
            and(
              eq(timeRecordTable.id, timeRecordId),
              eq(timeRecordTable.workspaceId, scope.workspaceId),
              eq(timeRecordTable.workspaceMemberId, scope.workspaceMemberId)
            )
          )
          .limit(1)
          .for("update")
          .execute(),
    });

    const findTimer = SqlSchema.findOneOption({
      Request: Schema.Struct({ scope: TimeRecordScope }),
      Result: TimeRecordRow,
      execute: ({ scope }) =>
        database.drizzle
          .select()
          .from(timeRecordTable)
          .where(
            and(
              eq(timeRecordTable.workspaceId, scope.workspaceId),
              eq(timeRecordTable.workspaceMemberId, scope.workspaceMemberId),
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
              eq(
                timeRecordTable.workspaceMemberId,
                timeRecord.workspaceMemberId
              )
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
              eq(
                timeRecordTable.workspaceMemberId,
                timeRecord.workspaceMemberId
              )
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
            Effect.mapError(
              mapFindOneError(
                () =>
                  new TimeRecordNotFoundError({ timeRecordId: timeRecord.id })
              )
            )
          );
        }),
      findTimer: ({ scope }) =>
        findTimer({ scope }).pipe(
          Effect.mapError(mapUnexpectedError),
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.succeed(Option.none()),
              onSome: (timeRecord) =>
                expectTimer(timeRecord).pipe(
                  Effect.map((timer) => Option.some(timer))
                ),
            })
          )
        ),
      findById: ({ scope, timeRecordId }) =>
        findTimeRecordById({
          scope,
          timeRecordId,
        }).pipe(Effect.mapError(mapUnexpectedError)),
      insert: ({ scope, timeRecord }) =>
        Effect.gen(function* () {
          yield* validateOwnership(scope, timeRecord);
          return yield* insertTimeRecord({ timeRecord }).pipe(
            Effect.mapError(mapProjectReferenceError(timeRecord.projectId))
          );
        }),
      update: ({ scope, timeRecord }) =>
        Effect.gen(function* () {
          yield* validateOwnership(scope, timeRecord);
          return yield* updateTimeRecord({ timeRecord }).pipe(
            Effect.mapError((error) =>
              timeRecord.projectId !== null &&
              isProjectWorkspaceForeignKeyViolation(error)
                ? new ProjectNotFoundError({ projectId: timeRecord.projectId })
                : mapFindOneError(
                    () =>
                      new TimeRecordNotFoundError({
                        timeRecordId: timeRecord.id,
                      })
                  )(error)
            )
          );
        }),
    });
  })
);
