import { Database } from "@recount/db";
import type {
  CreateCompletedTimeEntryCommand,
  DeleteTimeEntryCommand,
  StartTimerCommand,
  StopTimerCommand,
  UpdateCompletedTimeEntryCommand,
} from "@recount/modules/time-tracking";
import { TimeTrackingCommands } from "@recount/modules/time-tracking";
import { Context, Effect, Layer } from "effect";

export class TimeTrackingOperations extends Context.Service<TimeTrackingOperations>()(
  "@recount/runtime-server/TimeTrackingOperations",
  {
    make: Effect.gen(function* () {
      const database = yield* Database;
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
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(
    TimeTrackingOperations,
    TimeTrackingOperations.make
  );
}
