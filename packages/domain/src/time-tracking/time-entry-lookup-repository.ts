import type { WorkspaceMemberId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { Timer } from "./time-entry/timer.ts";

interface TimeEntryLookupRepositoryShape {
  readonly findTimer: (
    workspaceMemberId: WorkspaceMemberId
  ) => Effect.Effect<Option.Option<Timer>>;
}

/** Workspace-scoped reads for other capabilities. It takes no lock: see docs/architecture.md. */
export class TimeEntryLookupRepository extends Context.Service<
  TimeEntryLookupRepository,
  TimeEntryLookupRepositoryShape
>()("@recount/domain/time-tracking/TimeEntryLookupRepository") {}
