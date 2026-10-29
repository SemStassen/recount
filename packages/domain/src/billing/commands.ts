import { TaggedCommand } from "@recount/kernel";
import { Schema } from "effect";

import { BillingSettingsPatch } from "./billing-settings.ts";
import { HourlyRateAmount, HourlyRateTarget } from "./hourly-rate.ts";

/** Sets or, with a null amount, removes the Hourly Rate of a target. */
export const SetHourlyRateCommand = TaggedCommand("billing/SetHourlyRate", {
  target: HourlyRateTarget,
  amount: Schema.NullOr(HourlyRateAmount),
});

export type SetHourlyRateCommand = typeof SetHourlyRateCommand.Type;

export const UpdateBillingSettingsCommand = TaggedCommand(
  "billing/UpdateBillingSettings",
  {
    patch: BillingSettingsPatch,
  }
);

export type UpdateBillingSettingsCommand =
  typeof UpdateBillingSettingsCommand.Type;
