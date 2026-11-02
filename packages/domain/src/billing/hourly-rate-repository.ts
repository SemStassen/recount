import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { HourlyRate, HourlyRateTarget } from "./hourly-rate.ts";

interface HourlyRateRepositoryShape {
  readonly findByTarget: (
    target: HourlyRateTarget
  ) => Effect.Effect<Option.Option<HourlyRate>>;
  readonly insert: (hourlyRate: HourlyRate) => Effect.Effect<HourlyRate>;
  readonly update: (hourlyRate: HourlyRate) => Effect.Effect<HourlyRate>;
  readonly delete: (hourlyRate: HourlyRate) => Effect.Effect<void>;
}

export class HourlyRateRepository extends Context.Service<
  HourlyRateRepository,
  HourlyRateRepositoryShape
>()("@recount/domain/billing/HourlyRateRepository") {}
