import {
  CreateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  StartTimerCommand,
  StopTimerCommand,
  UpdateCompletedTimeEntryCommand,
  TimeTrackingOperations,
} from "@recount/modules/time-tracking";
import { TimeTrackingRpcs } from "@recount/protocol/rpc/v1";
import {
  ActivityNotFoundError,
  ActivityNotAssignableError,
  CompletedTimeEntryExpectedError,
  InvalidTimeEntryIntervalError,
  NoActiveTimerError,
  ProjectNotFoundError,
  TimeEntryNotFoundError,
  TimerAlreadyRunningError,
  TimerExpectedError,
} from "@recount/protocol/rpc/v1/errors";
import { TimeTrackingQueries } from "@recount/runtime-server/modules/time-tracking";
import { Effect, Option, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const TimeTrackingRpcHandlersLayer = TimeTrackingRpcs.toLayer({
  "v1/time-tracking/start-timer": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.startTimer")(
      function* (payload) {
        const timeTrackingOperations = yield* TimeTrackingOperations;

        const command = yield* StartTimerCommand.makeEffect(payload);

        return yield* timeTrackingOperations.startTimer(command);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "time-tracking/TimerAlreadyRunningError": (e) =>
          Effect.fail(
            new TimerAlreadyRunningError({
              runningTimerId: e.timerId,
            })
          ),
        "project/ProjectNotFoundError": () =>
          Effect.fail(new ProjectNotFoundError()),
        "activity/ActivityNotFoundError": () =>
          Effect.fail(new ActivityNotFoundError()),
        "time-tracking/ActivityNotAssignableError": () =>
          Effect.fail(new ActivityNotAssignableError()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/time-tracking/stop-timer": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.stopTimer")(
      function* (payload) {
        const timeTrackingOperations = yield* TimeTrackingOperations;
        const command = yield* StopTimerCommand.makeEffect(payload);

        return yield* timeTrackingOperations.stopTimer(
          command.id,
          command.stoppedAt
        );
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "time-tracking/TimeEntryNotFoundError": () =>
          Effect.fail(new TimeEntryNotFoundError()),
        "time-tracking/TimerExpectedError": () =>
          Effect.fail(new TimerExpectedError()),
        "time-tracking/NoActiveTimerError": () =>
          Effect.fail(new NoActiveTimerError()),
        "time-tracking/InvalidTimeEntryIntervalError": () =>
          Effect.fail(new InvalidTimeEntryIntervalError()),
        "authorization/AuthorizationError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/time-tracking/create-time-entry": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.createTimeEntry")(
      function* (payload) {
        const timeTrackingOperations = yield* TimeTrackingOperations;

        const command =
          yield* CreateCompletedTimeEntryCommand.makeEffect(payload);

        return yield* timeTrackingOperations.createCompletedTimeEntry(command);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "time-tracking/InvalidTimeEntryIntervalError": () =>
          Effect.fail(new InvalidTimeEntryIntervalError()),
        "activity/ActivityNotFoundError": () =>
          Effect.fail(new ActivityNotFoundError()),
        "project/ProjectNotFoundError": () =>
          Effect.fail(new ProjectNotFoundError()),
        "time-tracking/ActivityNotAssignableError": () =>
          Effect.fail(new ActivityNotAssignableError()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/time-tracking/update-time-entry": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.updateTimeEntry")(
      function* (payload) {
        const timeTrackingOperations = yield* TimeTrackingOperations;

        const command =
          yield* UpdateCompletedTimeEntryCommand.makeEffect(payload);

        return yield* timeTrackingOperations.updateCompletedTimeEntry(
          command.id,
          command.patch
        );
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "time-tracking/TimeEntryNotFoundError": () =>
          Effect.fail(new TimeEntryNotFoundError()),
        "time-tracking/CompletedTimeEntryExpectedError": () =>
          Effect.fail(new CompletedTimeEntryExpectedError()),
        "project/ProjectNotFoundError": () =>
          Effect.fail(new ProjectNotFoundError()),
        "time-tracking/InvalidTimeEntryIntervalError": () =>
          Effect.fail(new InvalidTimeEntryIntervalError()),
        "activity/ActivityNotFoundError": () =>
          Effect.fail(new ActivityNotFoundError()),
        "time-tracking/ActivityNotAssignableError": () =>
          Effect.fail(new ActivityNotAssignableError()),
        "authorization/AuthorizationError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/time-tracking/delete-time-entry": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.deleteTimeEntry")(
      function* (payload) {
        const timeTrackingOperations = yield* TimeTrackingOperations;
        const command = yield* DeleteTimeEntryCommand.makeEffect(payload);

        return yield* timeTrackingOperations.deleteTimeEntry(command.id);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "time-tracking/TimeEntryNotFoundError": () =>
          Effect.fail(new TimeEntryNotFoundError()),
        "authorization/AuthorizationError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/time-tracking/get-active-timer": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.getActiveTimer")(
      function* () {
        const timeTrackingQueries = yield* TimeTrackingQueries;
        const maybeTimer = yield* timeTrackingQueries.getActiveTimer;

        return Option.getOrNull(maybeTimer);
      },
      Effect.catchTags({
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/time-tracking/get-time-entry": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.getTimeEntry")(
      function* (payload) {
        const timeTrackingQueries = yield* TimeTrackingQueries;

        return yield* timeTrackingQueries.getTimeEntry(payload.id);
      },
      Effect.catchTags({
        "time-tracking/TimeEntryNotFoundError": () =>
          Effect.fail(new TimeEntryNotFoundError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/time-tracking/list-time-entries": withWorkspaceExecution(
    Effect.fn("Rpc.TimeTracking.listTimeEntries")(
      function* () {
        const timeTrackingQueries = yield* TimeTrackingQueries;

        return yield* timeTrackingQueries.listTimeEntries;
      },
      Effect.catchTags({
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
});
