import { TimeRecordId, WorkspaceMemberId } from "@recount/core";
import { Schema } from "effect";

export class TimeRecordAlreadyExistsError extends Schema.TaggedErrorClass<TimeRecordAlreadyExistsError>()(
  "time-tracking/TimeRecordAlreadyExistsError",
  { timeRecordId: TimeRecordId }
) {}

export class TimeRecordNotFoundError extends Schema.TaggedErrorClass<TimeRecordNotFoundError>()(
  "time-tracking/TimeRecordNotFoundError",
  { timeRecordId: TimeRecordId }
) {}

export class TimerAlreadyRunningError extends Schema.TaggedErrorClass<TimerAlreadyRunningError>()(
  "time-tracking/TimerAlreadyRunningError",
  {
    workspaceMemberId: WorkspaceMemberId,
    runningTimeRecordId: Schema.optionalKey(TimeRecordId),
  }
) {}

export class StopBeforeStartError extends Schema.TaggedErrorClass<StopBeforeStartError>()(
  "time-tracking/StopBeforeStartError",
  {
    timeRecordId: TimeRecordId,
    startedAt: Schema.DateTimeUtc,
    stoppedAt: Schema.DateTimeUtc,
  }
) {}

export class ExpectedTimeEntryError extends Schema.TaggedErrorClass<ExpectedTimeEntryError>()(
  "time-tracking/ExpectedTimeEntryError",
  { timeRecordId: TimeRecordId }
) {}
