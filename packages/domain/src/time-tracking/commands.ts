import { generateUUID, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import {
  CompletedTimeEntry,
  CompletedTimeEntryPatch,
} from "./time-entry/completed-time-entry.ts";
import { Timer } from "./time-entry/timer.ts";

const GeneratedTimeEntryId = TimeEntryId.pipe(
  Schema.withConstructorDefault(
    Effect.sync(() => TimeEntryId.make(generateUUID()))
  )
);

export const StartTimerCommand = Schema.Struct({
  id: GeneratedTimeEntryId,
  projectId: Timer.fields.projectId.pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  activityId: Timer.fields.activityId.pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  startedAt: Timer.fields.startedAt.pipe(
    Schema.withConstructorDefault(DateTime.now)
  ),
});

export type StartTimerCommand = typeof StartTimerCommand.Type;

export const StopTimerCommand = Schema.Struct({
  id: Schema.optionalKey(TimeEntryId),
  stoppedAt: CompletedTimeEntry.fields.stoppedAt.pipe(
    Schema.withConstructorDefault(DateTime.now)
  ),
});

export type StopTimerCommand = typeof StopTimerCommand.Type;

export const CreateCompletedTimeEntryCommand = Schema.Struct({
  id: GeneratedTimeEntryId,
  projectId: CompletedTimeEntry.fields.projectId.pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  activityId: CompletedTimeEntry.fields.activityId.pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  startedAt: CompletedTimeEntry.fields.startedAt,
  stoppedAt: CompletedTimeEntry.fields.stoppedAt,
});

export type CreateCompletedTimeEntryCommand =
  typeof CreateCompletedTimeEntryCommand.Type;

export const UpdateCompletedTimeEntryCommand = Schema.Struct({
  id: TimeEntryId,
  patch: CompletedTimeEntryPatch,
});

export type UpdateCompletedTimeEntryCommand =
  typeof UpdateCompletedTimeEntryCommand.Type;

export const DeleteTimeEntryCommand = Schema.Struct({
  id: TimeEntryId,
});

export type DeleteTimeEntryCommand = typeof DeleteTimeEntryCommand.Type;

export const SplitTimeEntryCommand = Schema.Struct({
  id: TimeEntryId,
  at: CompletedTimeEntry.fields.stoppedAt,
  secondId: GeneratedTimeEntryId,
});

export type SplitTimeEntryCommand = typeof SplitTimeEntryCommand.Type;

export const MergeTimeEntriesCommand = Schema.Struct({
  id: TimeEntryId,
  otherId: TimeEntryId,
}).check(
  Schema.makeFilter(({ id, otherId }) =>
    id === otherId
      ? { path: ["otherId"], issue: "otherId must name another time entry" }
      : true
  )
);

export type MergeTimeEntriesCommand = typeof MergeTimeEntriesCommand.Type;
