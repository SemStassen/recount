import type * as CalendarDate from "@recount/kernel/calendar-date";
import { Schema } from "effect";

import { HourlyRateAmountFromString } from "#billing";
import type { HourlyRate, HourlyRateTarget } from "#billing";

export type HourlyRateFixtureInput =
  | {
      readonly target: HourlyRateTarget;
      readonly amount: string;
      readonly effectiveFrom?: null;
    }
  | {
      readonly target: HourlyRateTarget;
      /** Null clears the rate from `effectiveFrom` on. */
      readonly amount: string | null;
      readonly effectiveFrom: CalendarDate.CalendarDate;
    };

/** An Hourly Rate from its amount as typed in a form, such as "95.50". */
export function makeHourlyRateFixture(
  input: HourlyRateFixtureInput
): HourlyRate {
  if (input.effectiveFrom == null) {
    return {
      target: input.target,
      effectiveFrom: null,
      amount: Schema.decodeSync(HourlyRateAmountFromString)(input.amount),
    };
  }

  return {
    target: input.target,
    effectiveFrom: input.effectiveFrom,
    amount:
      input.amount === null
        ? null
        : Schema.decodeSync(HourlyRateAmountFromString)(input.amount),
  };
}
