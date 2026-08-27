import { Database } from "@recount/db";
import type {
  CreateTimeEntryCommand,
  DeleteTimeEntryCommand,
  StartTimerCommand,
  StopTimerCommand,
  UpdateTimeEntryCommand,
} from "@recount/time-tracking";
import { TimeTrackingCommands } from "@recount/time-tracking";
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
        createTimeEntry: (command: CreateTimeEntryCommand) =>
          Effect.gen(function* () {
            return yield* database.withTransaction(
              commands.createTimeEntry(command)
            );
          }),
        updateTimeEntry: (command: UpdateTimeEntryCommand) =>
          Effect.gen(function* () {
            return yield* database.withTransaction(
              commands.updateTimeEntry(command)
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
