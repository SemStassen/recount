import { TimeRecordId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";

export class TimeRecordNotFoundError extends Schema.TaggedError<TimeRecordNotFoundError>()(
  "time-tracking/TimeRecordNotFoundError",
  { timeRecordId: TimeRecordId }
) {}

export class TimerAlreadyRunningError extends Schema.TaggedError<TimerAlreadyRunningError>()(
  "time-tracking/TimerAlreadyRunningError",
  {
    workspaceMemberId: WorkspaceMemberId,
    runningTimeRecordId: Schema.optionalKey(TimeRecordId),
  }
) {}

export class TimeEntryExpectedError extends Schema.TaggedError<TimeEntryExpectedError>()(
  "time-tracking/TimeEntryExpectedError",
  { timeRecordId: TimeRecordId }
) {}
