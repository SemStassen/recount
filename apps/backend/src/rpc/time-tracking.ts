import { TimeTrackingRpcs } from "@recount/protocol/rpc/v1";
import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  ProjectNotFoundError,
  TimeEntryExpectedError,
  TimeRecordNotFoundError,
  TimerAlreadyRunningError,
} from "@recount/protocol/rpc/v1/errors";
import { TimeTrackingOperations } from "@recount/runtime-server";
import { Effect } from "effect";

export const TimeTrackingRpcHandlersLayer = TimeTrackingRpcs.toLayer(
  Effect.gen(function* () {
    const operations = yield* TimeTrackingOperations;

    return {
      "v1/time-tracking/start-timer": Effect.fn("Rpc.TimeTracking.startTimer")(
        (payload) => operations.startTimer(payload),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationDeniedError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "project/ProjectNotFoundError": () =>
            Effect.fail(new ProjectNotFoundError()),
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
        (payload) => operations.stopTimer(payload),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationDeniedError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
          "time-tracking/TimeRecordNotFoundError": () =>
            Effect.fail(new TimeRecordNotFoundError()),
        })
      ),
      "v1/time-tracking/create-time-entry": Effect.fn(
        "Rpc.TimeTracking.createTimeEntry"
      )(
        (payload) => operations.createTimeEntry(payload),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationDeniedError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "project/ProjectNotFoundError": () =>
            Effect.fail(new ProjectNotFoundError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
        })
      ),
      "v1/time-tracking/update-time-entry": Effect.fn(
        "Rpc.TimeTracking.updateTimeEntry"
      )(
        (payload) => operations.updateTimeEntry(payload),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationDeniedError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "project/ProjectNotFoundError": () =>
            Effect.fail(new ProjectNotFoundError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
          "time-tracking/TimeEntryExpectedError": () =>
            Effect.fail(new TimeEntryExpectedError()),
          "time-tracking/TimeRecordNotFoundError": () =>
            Effect.fail(new TimeRecordNotFoundError()),
        })
      ),
      "v1/time-tracking/delete-time-entry": Effect.fn(
        "Rpc.TimeTracking.deleteTimeEntry"
      )(
        (payload) => operations.deleteTimeEntry(payload),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationDeniedError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
          "time-tracking/TimeEntryExpectedError": () =>
            Effect.fail(new TimeEntryExpectedError()),
          "time-tracking/TimeRecordNotFoundError": () =>
            Effect.fail(new TimeRecordNotFoundError()),
        })
      ),
    };
  })
);
