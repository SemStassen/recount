import { workspaceMembersWith, TaggedCommand } from "@recount/kernel";
import { Schema } from "effect";

import { ClientNotFoundError } from "#client";
import { ProjectNotFoundError } from "#project";

import { BillingSettingsPatch } from "./billing-settings.ts";
import { HourlyRateAmount, HourlyRateTarget } from "./hourly-rate.ts";

export const SetHourlyRateCommand = TaggedCommand(
  "billing/SetHourlyRate",
  {
    target: HourlyRateTarget,
    amount: Schema.NullOr(HourlyRateAmount),
  },
  {
    access: workspaceMembersWith("manageBilling"),
    rejects: [ClientNotFoundError, ProjectNotFoundError],
  }
);

export type SetHourlyRateCommand = typeof SetHourlyRateCommand.Type;

export const UpdateBillingSettingsCommand = TaggedCommand(
  "billing/UpdateBillingSettings",
  {
    patch: BillingSettingsPatch,
  },
  { access: workspaceMembersWith("manageBilling"), rejects: [] }
);

export type UpdateBillingSettingsCommand =
  typeof UpdateBillingSettingsCommand.Type;
