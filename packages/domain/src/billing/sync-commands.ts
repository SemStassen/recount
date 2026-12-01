import { workspaceMembersWith, WorkspaceCommand } from "@recount/kernel";
import { Schema } from "effect";

import { ClientNotFoundError } from "#client";
import { ProjectNotFoundError } from "#project";

import { BillingSettings, BillingSettingsPatch } from "./billing-settings.ts";
import {
  HourlyRate,
  HourlyRateAmount,
  HourlyRateTarget,
} from "./hourly-rate.ts";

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
    success: Schema.NullOr(HourlyRate),
  }
);

export type SetHourlyRateCommand = typeof SetHourlyRateCommand.Type;

export const UpdateBillingSettingsCommand = WorkspaceCommand(
  "billing/UpdateBillingSettings",
  {
    patch: BillingSettingsPatch,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("manageBilling"),
    rejects: [],
    success: BillingSettings,
  }
);

export type UpdateBillingSettingsCommand =
  typeof UpdateBillingSettingsCommand.Type;
