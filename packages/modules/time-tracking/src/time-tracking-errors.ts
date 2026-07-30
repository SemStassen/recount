import { TimeRecordId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";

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

export class TimeEntryExpectedError extends Schema.TaggedErrorClass<TimeEntryExpectedError>()(
  "time-tracking/TimeEntryExpectedError",
  { timeRecordId: TimeRecordId }
) {}
