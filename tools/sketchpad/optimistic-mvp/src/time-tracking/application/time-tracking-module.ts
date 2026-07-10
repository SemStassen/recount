import { Context, Effect, Layer } from "effect";

import type { TimeTrackingCommand } from "../contracts/time-tracking.commands";
import { emptyTimeTrackingChangeset } from "../contracts/time-tracking.results";
import type { TimeTrackingCommandResult } from "../contracts/time-tracking.results";
import { TimeTrackingValidationError } from "../domain/time-tracking.errors";
import type { TimeTrackingCommandError } from "../domain/time-tracking.errors";
import {
  ensureNoRunningTimer,
  ensureValidTimeRange,
  makeTimeEntry,
  makeTimer,
  requireTimer,
} from "../domain/time-tracking.rules";
import { TimeTrackingRepository } from "../ports/time-tracking-repository.service";

interface TimeTrackingModuleShape {
  readonly handle: (
    command: TimeTrackingCommand
  ) => Effect.Effect<TimeTrackingCommandResult, TimeTrackingCommandError>;
}

export const handleTimeTrackingCommand = Effect.fn(
  "timeTracking.handleCommand"
)(
  function* (command: TimeTrackingCommand) {
    const repository = yield* TimeTrackingRepository;

    switch (command.type) {
      case "timer.start": {
        const existingTimer = yield* repository.readTimer;

        yield* ensureNoRunningTimer(existingTimer);

        const timer = yield* makeTimer({
          id: command.timerId,
          startedAt: command.startedAt,
        });

        return {
          commandId: command.commandId,
          changeset: {
            ...emptyTimeTrackingChangeset(),
            timer: {
              created: timer,
              deleted: null,
            },
          },
        };
      }
      case "timer.stop": {
        const timerOption = yield* repository.readTimerById(command.timerId);
        const timer = yield* requireTimer(timerOption, command.timerId);

        yield* ensureValidTimeRange(timer.startedAt, command.stoppedAt);

        const timeEntry = yield* makeTimeEntry({
          id: timer.id,
          startedAt: timer.startedAt,
          stoppedAt: command.stoppedAt,
        });

        return {
          commandId: command.commandId,
          changeset: {
            ...emptyTimeTrackingChangeset(),
            timer: {
              created: null,
              deleted: timer.id,
            },
            timeEntries: {
              created: [timeEntry],
              updated: [],
            },
          },
        };
      }
      case "timeEntry.create": {
        yield* ensureValidTimeRange(command.startedAt, command.stoppedAt);

        const timeEntry = yield* makeTimeEntry({
          id: command.timeEntryId,
          startedAt: command.startedAt,
          stoppedAt: command.stoppedAt,
        });

        return {
          commandId: command.commandId,
          changeset: {
            ...emptyTimeTrackingChangeset(),
            timeEntries: {
              created: [timeEntry],
              updated: [],
            },
          },
        };
      }
      default: {
        return command satisfies never;
      }
    }
  },
  Effect.catchTags({
    SchemaError: (error) =>
      Effect.fail(new TimeTrackingValidationError({ cause: error })),
  })
);

export class TimeTrackingModule extends Context.Service<
  TimeTrackingModule,
  TimeTrackingModuleShape
>()("sketchpad/time-tracking/TimeTrackingModule") {
  static readonly layer = Layer.effect(
    TimeTrackingModule,
    Effect.gen(function* () {
      const repository = yield* TimeTrackingRepository;

      return TimeTrackingModule.of({
        handle: (command) =>
          handleTimeTrackingCommand(command).pipe(
            Effect.provideService(TimeTrackingRepository, repository)
          ),
      });
    })
  );
}
