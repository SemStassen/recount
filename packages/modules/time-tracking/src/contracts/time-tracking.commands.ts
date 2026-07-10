import { CommandId, TrackedTimeId } from "@recount/core";
import { Schema } from "effect";

export const StartTimerCommand = Schema.Struct({
  type: Schema.Literal("timer.start"),
  commandId: CommandId,
  timerId: TrackedTimeId,
  startedAt: Schema.Date,
});

export type StartTimerCommand = typeof StartTimerCommand.Type;

export const StopTimerCommand = Schema.Struct({
  type: Schema.Literal("timer.stop"),
  commandId: CommandId,
  timerId: TrackedTimeId,
  stoppedAt: Schema.Date,
});

export type StopTimerCommand = typeof StopTimerCommand.Type;

export const CreateTimeEntryCommand = Schema.Struct({
  type: Schema.Literal("timeEntry.create"),
  commandId: CommandId,
  timeEntryId: TrackedTimeId,
  startedAt: Schema.Date,
  stoppedAt: Schema.Date,
});

export type CreateTimeEntryCommand = typeof CreateTimeEntryCommand.Type;

export const TimeTrackingCommand = Schema.Union([
  StartTimerCommand,
  StopTimerCommand,
  CreateTimeEntryCommand,
]);

export type TimeTrackingCommand = typeof TimeTrackingCommand.Type;

export type TimeTrackingCommandExecution = "optimistic" | "serverOnly";

export const timeTrackingCommandExecution = {
  "timer.start": "optimistic",
  "timer.stop": "optimistic",
  "timeEntry.create": "optimistic",
} satisfies Record<TimeTrackingCommand["type"], TimeTrackingCommandExecution>;

export const getTimeTrackingCommandExecution = (
  command: TimeTrackingCommand
): TimeTrackingCommandExecution => timeTrackingCommandExecution[command.type];
