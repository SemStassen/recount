import { generateUUID, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect } from "effect";
import * as S from "effect/Schema";

import {
  CompletedTimeEntry,
  CompletedTimeEntryPatch,
} from "./time-entry/completed-time-entry.ts";
import { Timer } from "./time-entry/timer.ts";

const GeneratedTimeEntryId = TimeEntryId.pipe(
  S.withConstructorDefault(Effect.sync(() => TimeEntryId.make(generateUUID())))
);

export const StartTimerCommand = S.Struct({
  id: GeneratedTimeEntryId,
  projectId: Timer.fields.projectId.pipe(
    S.withConstructorDefault(Effect.succeed(null))
  ),
  startedAt: Timer.fields.startedAt.pipe(
    S.withConstructorDefault(DateTime.now)
  ),
});
export type StartTimerCommand = typeof StartTimerCommand.Type;

export const StopTimerCommand = S.Struct({
  id: S.optionalKey(TimeEntryId),
  stoppedAt: CompletedTimeEntry.fields.stoppedAt.pipe(
    S.withConstructorDefault(DateTime.now)
  ),
});
export type StopTimerCommand = typeof StopTimerCommand.Type;

export const CreateCompletedTimeEntryCommand = S.Struct({
  id: GeneratedTimeEntryId,
  projectId: CompletedTimeEntry.fields.projectId.pipe(
    S.withConstructorDefault(Effect.succeed(null))
  ),
  startedAt: CompletedTimeEntry.fields.startedAt,
  stoppedAt: CompletedTimeEntry.fields.stoppedAt,
});
export type CreateCompletedTimeEntryCommand =
  typeof CreateCompletedTimeEntryCommand.Type;

export const UpdateCompletedTimeEntryCommand = S.Struct({
  id: TimeEntryId,
  patch: CompletedTimeEntryPatch,
});
export type UpdateCompletedTimeEntryCommand =
  typeof UpdateCompletedTimeEntryCommand.Type;

export const DeleteTimeEntryCommand = S.Struct({
  id: TimeEntryId,
});
export type DeleteTimeEntryCommand = typeof DeleteTimeEntryCommand.Type;
