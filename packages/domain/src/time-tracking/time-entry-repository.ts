import type { TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { TimeEntryRow } from "./time-entry/time-entry-row.ts";
import type { TimeEntryNotFoundError } from "./time-tracking-errors.ts";

interface TimeEntryRepositoryShape {
  readonly insert: (row: TimeEntryRow) => Effect.Effect<TimeEntryRow>;
  readonly update: (
    row: TimeEntryRow
  ) => Effect.Effect<TimeEntryRow, TimeEntryNotFoundError>;
  readonly delete: (
    timeEntry: TimeEntryRow
  ) => Effect.Effect<void, TimeEntryNotFoundError>;
  readonly findActiveTimer: (
    workspaceMemberId: WorkspaceMemberId
  ) => Effect.Effect<Option.Option<TimeEntryRow>>;
  readonly findByIdForUpdate: (
    timeEntryId: TimeEntryId
  ) => Effect.Effect<Option.Option<TimeEntryRow>>;
}

export class TimeEntryRepository extends Context.Service<
  TimeEntryRepository,
  TimeEntryRepositoryShape
>()("@recount/time-tracking/TimeEntryRepository") {}
