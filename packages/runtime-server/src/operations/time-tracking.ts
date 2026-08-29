import { Database } from "@recount/db";
import { RepositoryError, WorkspaceActor } from "@recount/kernel";
import type {
  CreateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  StartTimerCommand,
  StopTimerCommand,
  UpdateCompletedTimeEntryCommand,
} from "@recount/time-tracking";
import {
  isCompletedTimeEntry,
  timeEntryFromRow,
  TimeEntryRepository,
  TimeTrackingCommands,
} from "@recount/time-tracking";
import { Context, Effect, Layer, Option } from "effect";

export class TimeTrackingOperations extends Context.Service<TimeTrackingOperations>()(
  "@recount/runtime-server/TimeTrackingOperations",
  {
    make: Effect.gen(function* () {
      const database = yield* Database;
      const timeEntryRepo = yield* TimeEntryRepository;
      const commands = yield* TimeTrackingCommands;

      return {
        startTimer: (command: StartTimerCommand) =>
          Effect.gen(function* () {
            return yield* database.withTransaction(
              commands.startTimer(command)
            );
          }),
        stopTimer: (command: StopTimerCommand) =>
          Effect.gen(function* () {
            return yield* database.withTransaction(commands.stopTimer(command));
          }),
        createTimeEntry: (command: CreateCompletedTimeEntryCommand) =>
          Effect.gen(function* () {
            return yield* database.withTransaction(
              commands.createCompletedTimeEntry(command)
            );
          }),
        updateTimeEntry: (command: UpdateCompletedTimeEntryCommand) =>
          Effect.gen(function* () {
            return yield* database.withTransaction(
              commands.updateCompletedTimeEntry(command)
            );
          }),
        deleteTimeEntry: (command: DeleteTimeEntryCommand) =>
          Effect.gen(function* () {
            return yield* database.withTransaction(
              commands.deleteTimeEntry(command)
            );
          }),
        getActiveTimer: () =>
          Effect.gen(function* () {
            const workspaceActor = yield* WorkspaceActor;

            const maybeRow = yield* timeEntryRepo.findTimer(
              workspaceActor.workspaceMemberId
            );

            if (Option.isNone(maybeRow)) {
              return Option.none();
            }

            const timeEntry = timeEntryFromRow(maybeRow.value);

            if (isCompletedTimeEntry(timeEntry)) {
              return yield* new RepositoryError.Unexpected({
                cause: "findTimer returned a completed time entry",
              });
            }

            return Option.some(timeEntry);
          }),
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(
    TimeTrackingOperations,
    TimeTrackingOperations.make
  );
}
