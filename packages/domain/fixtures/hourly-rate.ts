import { Schema } from "effect";

import { HourlyRate, HourlyRateAmountFromString } from "#billing";

export type HourlyRateFixtureInput = Pick<HourlyRate, "target"> & {
  readonly amount: string;
};

/** An Hourly Rate from its amount as typed in a form, such as "95.50". */
export const makeHourlyRateFixture = ({
  target,
  amount,
}: HourlyRateFixtureInput) =>
  HourlyRate.make({
    target,
    amount: Schema.decodeSync(HourlyRateAmountFromString)(amount),
  });
