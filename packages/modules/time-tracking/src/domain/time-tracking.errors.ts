import { TrackedTimeId } from "@recount/core";
import type { RepositoryError } from "@recount/core";
import { Schema } from "effect";

import { Timer } from "./timer.entity";

export class TimerAlreadyRunningError extends Schema.TaggedErrorClass<TimerAlreadyRunningError>()(
  "time-tracking/TimerAlreadyRunningError",
  {
    timer: Timer.entity,
  }
) {}

export class TimerNotFoundError extends Schema.TaggedErrorClass<TimerNotFoundError>()(
  "time-tracking/TimerNotFoundError",
  {
    timerId: TrackedTimeId,
  }
) {}

export class InvalidTimeRangeError extends Schema.TaggedErrorClass<InvalidTimeRangeError>()(
  "time-tracking/InvalidTimeRangeError",
  {
    startedAt: Schema.Date,
    stoppedAt: Schema.Date,
  }
) {}

export class TimeTrackingValidationError extends Schema.TaggedErrorClass<TimeTrackingValidationError>()(
  "time-tracking/TimeTrackingValidationError",
  {
    cause: Schema.Unknown,
  }
) {}

export type TimeTrackingDomainError =
  | InvalidTimeRangeError
  | TimerAlreadyRunningError
  | TimerNotFoundError;

export type TimeTrackingCommandError =
  | RepositoryError
  | TimeTrackingDomainError
  | TimeTrackingValidationError;
