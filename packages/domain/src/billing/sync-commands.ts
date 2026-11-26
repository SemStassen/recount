import { workspaceMembersWith, WorkspaceCommand } from "@recount/kernel";
import { Schema } from "effect";

import { ClientNotFoundError } from "#client";
import { ProjectNotFoundError } from "#project";

import { BillingSettingsPatch } from "./billing-settings.ts";
import { HourlyRateAmount, HourlyRateTarget } from "./hourly-rate.ts";

export const SetHourlyRateCommand = WorkspaceCommand(
  "billing/SetHourlyRate",
  {
    target: HourlyRateTarget,
    amount: Schema.NullOr(HourlyRateAmount),
  },
  {
    lane: "sync",
    access: workspaceMembersWith("manageBilling"),
    rejects: [ClientNotFoundError, ProjectNotFoundError],
  }
);

export type SetHourlyRateCommand = typeof SetHourlyRateCommand.Type;

export const UpdateBillingSettingsCommand = WorkspaceCommand(
  "billing/UpdateBillingSettings",
  {
    patch: BillingSettingsPatch,
  },
  { lane: "sync", access: workspaceMembersWith("manageBilling"), rejects: [] }
);

export type UpdateBillingSettingsCommand =
  typeof UpdateBillingSettingsCommand.Type;
