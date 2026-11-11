import type {
  WorkspaceWriteOrder,
  AuthorizationError,
  TimeEntryId,
} from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { TimeEntry } from "./time-entry/time-entry.ts";
import type { TimeEntryNotFoundError } from "./time-tracking-errors.ts";

interface TimeEntryRepositoryShape {
  readonly getById: (
    timeEntryId: TimeEntryId
  ) => Effect.Effect<TimeEntry, TimeEntryNotFoundError, WorkspaceWriteOrder>;
  readonly insert: (
    timeEntry: TimeEntry
  ) => Effect.Effect<TimeEntry, AuthorizationError, WorkspaceWriteOrder>;
  readonly update: (
    timeEntry: TimeEntry
  ) => Effect.Effect<TimeEntry, never, WorkspaceWriteOrder>;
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
