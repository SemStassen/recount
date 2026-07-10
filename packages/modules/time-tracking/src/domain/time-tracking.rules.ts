import type { TrackedTimeId } from "@recount/core";
import { Effect, Option } from "effect";

import { TimeEntry } from "./time-entry.entity";
import {
  InvalidTimeRangeError,
  TimerAlreadyRunningError,
  TimerNotFoundError,
} from "./time-tracking.errors";
import { Timer } from "./timer.entity";

type TimerEntity = typeof Timer.entity.Type;

type TimerCreate = Parameters<typeof Timer.makeEffect>[0];
type TimeEntryCreate = Parameters<typeof TimeEntry.makeEffect>[0];

export const ensureNoRunningTimer = (
  timer: Option.Option<TimerEntity>
): Effect.Effect<void, TimerAlreadyRunningError> =>
  Option.isSome(timer)
    ? Effect.fail(new TimerAlreadyRunningError({ timer: timer.value }))
    : Effect.void;

export const requireTimer = (
  timer: Option.Option<TimerEntity>,
  timerId: TrackedTimeId
): Effect.Effect<TimerEntity, TimerNotFoundError> =>
  Option.isSome(timer)
    ? Effect.succeed(timer.value)
    : Effect.fail(new TimerNotFoundError({ timerId }));

export const ensureValidTimeRange = (
  startedAt: Date,
  stoppedAt: Date
): Effect.Effect<void, InvalidTimeRangeError> =>
  stoppedAt > startedAt
    ? Effect.void
    : Effect.fail(new InvalidTimeRangeError({ startedAt, stoppedAt }));

export const makeTimer = (timer: TimerCreate) => Timer.makeEffect(timer);

export const makeTimeEntry = (timeEntry: TimeEntryCreate) =>
  TimeEntry.makeEffect(timeEntry);
