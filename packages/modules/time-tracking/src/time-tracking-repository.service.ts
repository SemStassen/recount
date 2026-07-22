import type { RepositoryError } from "@recount/core";
import type { Effect, Option } from "effect";
import { Context } from "effect";

import type {
  TimeEntry,
  Timer,
  TimeRecord,
  TimeRecordScope,
  TimeEntryUpdate,
} from "./time-record";
import type {
  TimerAlreadyRunningError,
  TimeRecordAlreadyExistsError,
  TimeRecordNotFoundError,
} from "./time-tracking-errors";

interface TimeTrackingRepositoryShape {
  readonly deleteTimeEntry: (params: {
    readonly scope: TimeRecordScope;
    readonly timeRecordId: TimeRecord["id"];
  }) => Effect.Effect<TimeEntry, TimeRecordNotFoundError | RepositoryError>;
  readonly findTimer: (params: {
    readonly scope: TimeRecordScope;
  }) => Effect.Effect<Option.Option<Timer>, RepositoryError>;
  readonly get: (params: {
    readonly scope: TimeRecordScope;
    readonly timeRecordId: TimeRecord["id"];
  }) => Effect.Effect<TimeRecord, TimeRecordNotFoundError | RepositoryError>;
  readonly insertTimer: (params: {
    readonly scope: TimeRecordScope;
    readonly timer: Timer;
  }) => Effect.Effect<
    Timer,
    TimerAlreadyRunningError | TimeRecordAlreadyExistsError | RepositoryError
  >;
  readonly insertTimeEntry: (params: {
    readonly scope: TimeRecordScope;
    readonly timeEntry: TimeEntry;
  }) => Effect.Effect<
    TimeEntry,
    TimeRecordAlreadyExistsError | RepositoryError
  >;
  readonly stopTimer: (params: {
    readonly scope: TimeRecordScope;
    readonly timeEntry: TimeEntry;
  }) => Effect.Effect<TimeEntry, TimeRecordNotFoundError | RepositoryError>;
  readonly updateTimeEntry: (params: {
    readonly scope: TimeRecordScope;
    readonly timeRecordId: TimeRecord["id"];
    readonly patch: typeof TimeEntryUpdate.Type;
  }) => Effect.Effect<TimeEntry, TimeRecordNotFoundError | RepositoryError>;
}

export class TimeTrackingRepository extends Context.Service<
  TimeTrackingRepository,
  TimeTrackingRepositoryShape
>()("@recount/time-tracking/TimeTrackingRepository") {}
