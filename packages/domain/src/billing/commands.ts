import { TaggedCommand } from "@recount/kernel";
import { Schema } from "effect";

import { ProjectNotFoundError } from "#project";
import { WorkspaceMemberNotFoundError } from "#workspace-member";

import { BillingSettingsPatch } from "./billing-settings.ts";
import { HourlyRateAmount, HourlyRateTarget } from "./hourly-rate.ts";

/** Sets or, with a null amount, removes the Hourly Rate of a target. */
export const SetHourlyRateCommand = TaggedCommand(
  "billing/SetHourlyRate",
  {
    target: HourlyRateTarget,
    amount: Schema.NullOr(HourlyRateAmount),
  },
  { rejects: [ProjectNotFoundError, WorkspaceMemberNotFoundError] }
);

export type SetHourlyRateCommand = typeof SetHourlyRateCommand.Type;

export const UpdateBillingSettingsCommand = TaggedCommand(
  "billing/UpdateBillingSettings",
  {
    patch: BillingSettingsPatch,
  },
  { rejects: [] }
);

export type UpdateBillingSettingsCommand =
  typeof UpdateBillingSettingsCommand.Type;
