import { Context } from "effect";
import type { Effect } from "effect";

import type { HourlyRate, HourlyRateTarget } from "./hourly-rate.ts";

interface HourlyRateRepositoryShape {
  /** Inserts the rate, or replaces the amount when its target has one. */
  readonly upsert: (hourlyRate: HourlyRate) => Effect.Effect<HourlyRate>;
  readonly delete: (target: HourlyRateTarget) => Effect.Effect<void>;
}

export class HourlyRateRepository extends Context.Service<
  HourlyRateRepository,
  HourlyRateRepositoryShape
>()("@recount/domain/billing/HourlyRateRepository") {}
