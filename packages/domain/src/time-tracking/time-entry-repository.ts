import type { TimeEntryId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { CompletedTimeEntry } from "./time-entry/completed-time-entry.ts";
import type { TimeEntry } from "./time-entry/time-entry.ts";
import type { Timer } from "./time-entry/timer.ts";
import type { TimeEntryNotFoundError } from "./time-tracking-errors.ts";

/**
 * The Time Entries the acting Member manages: their own, or every Time Entry of the Workspace when
 * their role has `manageTimeEntries`. Any other entry reads as missing, so a refusal never reveals
 * that it exists.
 */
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
