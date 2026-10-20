import type { WorkspaceMemberId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { TimeEntryRow } from "./time-entry/time-entry-row.ts";

interface TimeEntryLookupRepositoryShape {
  readonly findActiveTimer: (
    workspaceMemberId: WorkspaceMemberId
  ) => Effect.Effect<Option.Option<TimeEntryRow>>;
}

/**
 * Workspace-scoped reads of the Time Entry read model for decisions that
 * span Time Entries, such as one running Timer per Member.
 */
export class TimeEntryLookupRepository extends Context.Service<
  TimeEntryLookupRepository,
  TimeEntryLookupRepositoryShape
>()("@recount/time-tracking/TimeEntryLookupRepository") {}
