import type {
  RepositoryError,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { TimeEntry } from "./time-entry/time-entry.ts";
import type { Timer } from "./time-entry/timer.ts";
import type { TimeEntryNotFoundError } from "./time-tracking-errors.ts";

interface TimeEntryRepositoryShape {
  readonly insert: (
    timeEntry: TimeEntry
  ) => Effect.Effect<TimeEntry, RepositoryError.Unexpected>;
  readonly update: (
    timeEntry: TimeEntry
  ) => Effect.Effect<
    TimeEntry,
    TimeEntryNotFoundError | RepositoryError.Unexpected
  >;
  readonly delete: (
    timeEntry: TimeEntry
  ) => Effect.Effect<void, TimeEntryNotFoundError | RepositoryError.Unexpected>;
  readonly findTimer: (
    workspaceMemberId: WorkspaceMemberId
  ) => Effect.Effect<Option.Option<Timer>, RepositoryError.Unexpected>;
  readonly findById: (
    timeEntryId: TimeEntryId
  ) => Effect.Effect<Option.Option<TimeEntry>, RepositoryError.Unexpected>;
}

export class TimeEntryRepository extends Context.Service<
  TimeEntryRepository,
  TimeEntryRepositoryShape
>()("@recount/time-tracking/TimeEntryRepository") {}
