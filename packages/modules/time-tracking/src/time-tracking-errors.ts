import { TrackedTimeId, WorkspaceMemberId } from "@recount/core";
import { Schema } from "effect";

export class TrackedTimeAlreadyExistsError extends Schema.TaggedErrorClass<TrackedTimeAlreadyExistsError>()(
  "time-tracking/TrackedTimeAlreadyExistsError",
  { trackedTimeId: TrackedTimeId }
) {}

export class TrackedTimeNotFoundError extends Schema.TaggedErrorClass<TrackedTimeNotFoundError>()(
  "time-tracking/TrackedTimeNotFoundError",
  { trackedTimeId: TrackedTimeId }
) {}

export class TimerAlreadyRunningError extends Schema.TaggedErrorClass<TimerAlreadyRunningError>()(
  "time-tracking/TimerAlreadyRunningError",
  {
    workspaceMemberId: WorkspaceMemberId,
    runningTrackedTimeId: Schema.optionalKey(TrackedTimeId),
  }
) {}

export class StopBeforeStartError extends Schema.TaggedErrorClass<StopBeforeStartError>()(
  "time-tracking/StopBeforeStartError",
  {
    trackedTimeId: TrackedTimeId,
    startedAt: Schema.DateTimeUtc,
    stoppedAt: Schema.DateTimeUtc,
  }
) {}

export class ExpectedTimeEntryError extends Schema.TaggedErrorClass<ExpectedTimeEntryError>()(
  "time-tracking/ExpectedTimeEntryError",
  { trackedTimeId: TrackedTimeId }
) {}
