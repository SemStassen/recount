import type * as CalendarDate from "@recount/kernel/calendar-date";
import { Context } from "effect";
import type { Effect } from "effect";

import type { HourlyRate, HourlyRateTarget } from "./hourly-rate.ts";

interface HourlyRateRepositoryShape {
  readonly upsert: (hourlyRate: HourlyRate) => Effect.Effect<HourlyRate>;
  readonly delete: (
    target: HourlyRateTarget,
    effectiveFrom: CalendarDate.CalendarDate | null
  ) => Effect.Effect<void>;
}

export class HourlyRateRepository extends Context.Service<
  HourlyRateRepository,
  HourlyRateRepositoryShape
>()("@recount/domain/billing/HourlyRateRepository") {}
