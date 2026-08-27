import { generateUUID, TimeRecordId } from "@recount/kernel";
import { TimeTrackingRpcs } from "@recount/protocol/rpc/v1";
import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  InvalidTimeEntryIntervalError,
  TimeEntryExpectedError,
  TimeRecordNotFoundError,
  TimerAlreadyRunningError,
} from "@recount/protocol/rpc/v1/errors";
import { TimeTrackingOperations } from "@recount/runtime-server";
import {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  StartTimerCommand,
  StopTimerCommand,
  UpdateTimeEntryCommand,
} from "@recount/time-tracking";
import { Effect, Schema } from "effect";

export const TimeTrackingRpcHandlersLayer = TimeTrackingRpcs.toLayer(
  Effect.gen(function* () {
    const operations = yield* TimeTrackingOperations;

    return {
      "v1/time-tracking/start-timer": Effect.fn("Rpc.TimeTracking.startTimer")(
        (payload) =>
          Effect.gen(function* () {
            const command = yield* Schema.decodeUnknownEffect(
              StartTimerCommand
            )({
              id: payload.id ?? TimeRecordId.make(generateUUID()),
              projectId: payload.projectId ?? null,
              startedAt: payload.startedAt,
            });

            return yield* operations.startTimer(command);
          }),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
          "time-tracking/TimerAlreadyRunningError": (error) =>
            Effect.fail(
              new TimerAlreadyRunningError(
                error.runningTimeRecordId === undefined
                  ? {}
                  : { runningTimeRecordId: error.runningTimeRecordId }
              )
            ),
        })
      ),
      "v1/time-tracking/stop-timer": Effect.fn("Rpc.TimeTracking.stopTimer")(
        (payload) =>
          Effect.gen(function* () {
            const command =
              yield* Schema.decodeUnknownEffect(StopTimerCommand)(payload);

            return yield* operations.stopTimer(command);
          }),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
          "time-tracking/InvalidTimeEntryIntervalError": () =>
            Effect.fail(new InvalidTimeEntryIntervalError()),
          "time-tracking/TimerNotFoundError": () =>
            Effect.fail(new TimeRecordNotFoundError()),
        })
      ),
      "v1/time-tracking/create-time-entry": Effect.fn(
        "Rpc.TimeTracking.createTimeEntry"
      )(
        (payload) =>
          Effect.gen(function* () {
            const command = yield* Schema.decodeUnknownEffect(
              CreateTimeEntryCommand
            )({
              id: payload.id ?? TimeRecordId.make(generateUUID()),
              projectId: payload.projectId ?? null,
              startedAt: payload.startedAt,
              stoppedAt: payload.stoppedAt,
            });

            return yield* operations.createTimeEntry(command);
          }),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
          "time-tracking/InvalidTimeEntryIntervalError": () =>
            Effect.fail(new InvalidTimeEntryIntervalError()),
        })
      ),
      "v1/time-tracking/update-time-entry": Effect.fn(
        "Rpc.TimeTracking.updateTimeEntry"
      )(
        (payload) =>
          Effect.gen(function* () {
            const command = yield* Schema.decodeUnknownEffect(
              UpdateTimeEntryCommand
            )(payload);

            return yield* operations.updateTimeEntry(command);
          }),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
          "time-tracking/InvalidTimeEntryIntervalError": () =>
            Effect.fail(new InvalidTimeEntryIntervalError()),
        })
      ),
      "v1/time-tracking/delete-time-entry": Effect.fn(
        "Rpc.TimeTracking.deleteTimeEntry"
      )(
        (payload) =>
          Effect.gen(function* () {
            const command = yield* Schema.decodeUnknownEffect(
              DeleteTimeEntryCommand
            )(payload);

            return yield* operations.deleteTimeEntry(command);
          }),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
          "time-tracking/TimeEntryNotFoundError"
        })
      ),
    };
  })
);
