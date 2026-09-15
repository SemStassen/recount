import {
  CreateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  StartTimerCommand,
  StopTimerCommand,
  UpdateCompletedTimeEntryCommand,
  TimeTrackingCommandHandlers,
} from "@recount/modules/time-tracking";
import { TimeTrackingRpcs } from "@recount/protocol/rpc/v1";
import {
  CompletedTimeEntryExpectedError,
  InvalidTimeEntryIntervalError,
  NoActiveTimerError,
  TimeEntryNotFoundError,
  TimerAlreadyRunningError,
  TimerExpectedError,
} from "@recount/protocol/rpc/v1/errors";
import { TimeTrackingQueries } from "@recount/runtime-server/modules/time-tracking";
import { Effect, Option, SchemaIssue } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const TimeTrackingRpcHandlersLayer = TimeTrackingRpcs.toLayer(
  Effect.succeed({
    "v1/time-tracking/start-timer": withWorkspaceExecution(
      Effect.fn("Rpc.TimeTracking.startTimer")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* TimeTrackingCommandHandlers;

            const command = yield* StartTimerCommand.makeEffect(payload);

            return yield* commandHandlers.startTimer(command);
          }),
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
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/time-tracking/stop-timer": withWorkspaceExecution(
      Effect.fn("Rpc.TimeTracking.stopTimer")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* TimeTrackingCommandHandlers;
            const command = yield* StopTimerCommand.makeEffect(payload);

            return yield* commandHandlers.stopTimer(command);
          }),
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
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* TimeTrackingCommandHandlers;

            const command =
              yield* CreateCompletedTimeEntryCommand.makeEffect(payload);

            return yield* commandHandlers.createCompletedTimeEntry(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          "time-tracking/InvalidTimeEntryIntervalError": () =>
            Effect.fail(new InvalidTimeEntryIntervalError()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/time-tracking/update-time-entry": withWorkspaceExecution(
      Effect.fn("Rpc.TimeTracking.updateTimeEntry")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* TimeTrackingCommandHandlers;

            const command =
              yield* UpdateCompletedTimeEntryCommand.makeEffect(payload);

            return yield* commandHandlers.updateCompletedTimeEntry(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          "time-tracking/TimeEntryNotFoundError": () =>
            Effect.fail(new TimeEntryNotFoundError()),
          "time-tracking/CompletedTimeEntryExpectedError": () =>
            Effect.fail(new CompletedTimeEntryExpectedError()),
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
    "v1/time-tracking/delete-time-entry": withWorkspaceExecution(
      Effect.fn("Rpc.TimeTracking.deleteTimeEntry")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* TimeTrackingCommandHandlers;
            const command = yield* DeleteTimeEntryCommand.makeEffect(payload);

            return yield* commandHandlers.deleteTimeEntry(command);
          }),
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
        () =>
          Effect.gen(function* () {
            const queries = yield* TimeTrackingQueries;
            const maybeTimer = yield* queries.getActiveTimer();

            return Option.getOrNull(maybeTimer);
          }),
        Effect.catchTags({
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/time-tracking/list-time-entries": withWorkspaceExecution(
      Effect.fn("Rpc.TimeTracking.listTimeEntries")(
        () =>
          Effect.gen(function* () {
            const queries = yield* TimeTrackingQueries;

            return yield* queries.listTimeEntries();
          }),
        Effect.catchTags({
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
  })
);
