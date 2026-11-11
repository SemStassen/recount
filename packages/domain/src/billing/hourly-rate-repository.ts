import type { WorkspaceWriteOrder } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { HourlyRate, HourlyRateTarget } from "./hourly-rate.ts";

interface HourlyRateRepositoryShape {
  readonly upsert: (
    hourlyRate: HourlyRate
  ) => Effect.Effect<HourlyRate, never, WorkspaceWriteOrder>;
  readonly delete: (
    target: HourlyRateTarget
  ) => Effect.Effect<void, never, WorkspaceWriteOrder>;
}

export class HourlyRateRepository extends Context.Service<
  HourlyRateRepository,
  HourlyRateRepositoryShape
>()("@recount/domain/billing/HourlyRateRepository") {}
