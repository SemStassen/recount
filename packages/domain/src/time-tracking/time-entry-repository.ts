import type { TimeEntryId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { CompletedTimeEntry } from "./time-entry/completed-time-entry.ts";
import type { TimeEntry } from "./time-entry/time-entry.ts";
import type { Timer } from "./time-entry/timer.ts";
import type { TimeEntryNotFoundError } from "./time-tracking-errors.ts";

/** Every Time Entry of the acting Workspace. Who may change one is `canManageTimeEntry`. */
interface TimeEntryRepositoryShape {
  readonly getById: (
    timeEntryId: TimeEntryId
  ) => Effect.Effect<TimeEntry, TimeEntryNotFoundError>;
  /** The acting Member's own running Timer, whatever their role. */
  readonly findActiveTimer: Effect.Effect<Option.Option<Timer>>;
  readonly insertTimer: (timer: Timer) => Effect.Effect<Timer>;
  readonly insertCompletedTimeEntry: (
    timeEntry: CompletedTimeEntry
  ) => Effect.Effect<CompletedTimeEntry>;
  /** Also stores a stopped Timer, because a stopped Timer is a completed Time Entry. */
  readonly updateCompletedTimeEntry: (
    timeEntry: CompletedTimeEntry
  ) => Effect.Effect<CompletedTimeEntry>;
  readonly delete: (timeEntry: TimeEntry) => Effect.Effect<void>;
}

export class TimeEntryRepository extends Context.Service<
  TimeEntryRepository,
  TimeEntryRepositoryShape
>()("@recount/domain/time-tracking/TimeEntryRepository") {}
