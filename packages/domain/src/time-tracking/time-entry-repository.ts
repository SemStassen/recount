import type {
  WorkspaceWriteOrder,
  AuthorizationError,
  TimeEntryId,
} from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { CompletedTimeEntry } from "./time-entry/completed-time-entry.ts";
import type { TimeEntry } from "./time-entry/time-entry.ts";
import type { Timer } from "./time-entry/timer.ts";
import type { TimeEntryNotFoundError } from "./time-tracking-errors.ts";

interface TimeEntryRepositoryShape {
  readonly getById: (
    timeEntryId: TimeEntryId
  ) => Effect.Effect<TimeEntry, TimeEntryNotFoundError, WorkspaceWriteOrder>;
  /** The acting Member's own running Timer, whatever their role. */
  readonly findActiveTimer: Effect.Effect<
    Option.Option<Timer>,
    never,
    WorkspaceWriteOrder
  >;
  readonly insertTimer: (
    timer: Timer
  ) => Effect.Effect<Timer, never, WorkspaceWriteOrder>;
  readonly insertCompletedTimeEntry: (
    timeEntry: CompletedTimeEntry
  ) => Effect.Effect<
    CompletedTimeEntry,
    AuthorizationError,
    WorkspaceWriteOrder
  >;
  /** Also stores a stopped Timer, because a stopped Timer is a completed Time Entry. */
  readonly updateCompletedTimeEntry: (
    timeEntry: CompletedTimeEntry
  ) => Effect.Effect<CompletedTimeEntry, never, WorkspaceWriteOrder>;
  readonly delete: (
    timeEntry: TimeEntry
  ) => Effect.Effect<void, never, WorkspaceWriteOrder>;
}

/**
 * The Time Entries in the actor's `timeEntryScope`. Any other entry reads as missing, so a refusal never
 * reveals that it exists, and a new entry outside the scope fails with `AuthorizationError`.
 */
export class TimeEntryRepository extends Context.Service<
  TimeEntryRepository,
  TimeEntryRepositoryShape
>()("@recount/domain/time-tracking/TimeEntryRepository") {}
