import type { RepositoryError } from "@recount/core";
import type { Effect, Option } from "effect";
import { Context } from "effect";

import type {
  TimerAlreadyRunningError,
  TrackedTimeAlreadyExistsError,
  TrackedTimeNotFoundError,
} from "./time-tracking-errors";
import type {
  TimeEntry,
  Timer,
  TrackedTime,
  TrackedTimeScope,
} from "./tracked-time";

interface TimeTrackingRepositoryShape {
  readonly deleteTimeEntry: (params: {
    readonly scope: TrackedTimeScope;
    readonly trackedTimeId: TrackedTime["id"];
  }) => Effect.Effect<TimeEntry, TrackedTimeNotFoundError | RepositoryError>;
  readonly findRunning: (params: {
    readonly scope: TrackedTimeScope;
  }) => Effect.Effect<Option.Option<Timer>, RepositoryError>;
  readonly get: (params: {
    readonly scope: TrackedTimeScope;
    readonly trackedTimeId: TrackedTime["id"];
  }) => Effect.Effect<TrackedTime, TrackedTimeNotFoundError | RepositoryError>;
  readonly insertTimer: (params: {
    readonly scope: TrackedTimeScope;
    readonly timer: Timer;
  }) => Effect.Effect<
    Timer,
    TimerAlreadyRunningError | TrackedTimeAlreadyExistsError | RepositoryError
  >;
  readonly insertTimeEntry: (params: {
    readonly scope: TrackedTimeScope;
    readonly timeEntry: TimeEntry;
  }) => Effect.Effect<
    TimeEntry,
    TrackedTimeAlreadyExistsError | RepositoryError
  >;
  readonly completeTimer: (params: {
    readonly scope: TrackedTimeScope;
    readonly timeEntry: TimeEntry;
  }) => Effect.Effect<TimeEntry, TrackedTimeNotFoundError | RepositoryError>;
  readonly updateTimeEntry: (params: {
    readonly scope: TrackedTimeScope;
    readonly trackedTimeId: TrackedTime["id"];
    readonly patch: typeof TimeEntry.patch.Type;
  }) => Effect.Effect<TimeEntry, TrackedTimeNotFoundError | RepositoryError>;
}

export class TimeTrackingRepository extends Context.Service<
  TimeTrackingRepository,
  TimeTrackingRepositoryShape
>()("@recount/time-tracking/TimeTrackingRepository") {}
