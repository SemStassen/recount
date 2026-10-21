import type { TimeEntryId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { TimeEntryHistoryChange } from "./time-entry/time-entry-history.ts";

interface TimeEntryHistoryRepositoryShape {
  /** Records who made the change and when, in the caller's Transaction. */
  readonly append: (
    timeEntryId: TimeEntryId,
    change: TimeEntryHistoryChange
  ) => Effect.Effect<void>;
}

export class TimeEntryHistoryRepository extends Context.Service<
  TimeEntryHistoryRepository,
  TimeEntryHistoryRepositoryShape
>()("@recount/time-tracking/TimeEntryHistoryRepository") {}
