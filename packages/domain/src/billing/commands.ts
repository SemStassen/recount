import { Schema } from "effect";

import { BillingSettingsPatch } from "./billing-settings.ts";
import { HourlyRateAmount, HourlyRateTarget } from "./hourly-rate.ts";

/** Sets or, with a null amount, removes the Hourly Rate of a target. */
export const SetHourlyRateCommand = Schema.Struct({
  target: HourlyRateTarget,
  amount: Schema.NullOr(HourlyRateAmount),
});

export type SetHourlyRateCommand = typeof SetHourlyRateCommand.Type;

export const UpdateBillingSettingsCommand = Schema.Struct({
  patch: BillingSettingsPatch,
});

export type UpdateBillingSettingsCommand =
  typeof UpdateBillingSettingsCommand.Type;
