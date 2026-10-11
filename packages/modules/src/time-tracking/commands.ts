import { UuidGenerator, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import {
  CompletedTimeEntry,
  CompletedTimeEntryPatch,
} from "./time-entry/completed-time-entry.ts";
import { Timer } from "./time-entry/timer.ts";

const GeneratedTimeEntryId = TimeEntryId.pipe(
  Schema.withConstructorDefault(
    UuidGenerator.use((ids) =>
      ids.next.pipe(Effect.map((id) => TimeEntryId.make(id)))
    )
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
