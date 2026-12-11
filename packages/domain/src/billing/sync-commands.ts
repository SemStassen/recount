import { workspaceMembersWith, WorkspaceCommand } from "@recount/kernel";
import * as CalendarDate from "@recount/kernel/calendar-date";
import { Schema } from "effect";

import { ClientNotFoundError } from "#client";
import { ProjectNotFoundError } from "#project";

import { BillingSettings, BillingSettingsPatch } from "./billing-settings.ts";
import { HourlyRate, HourlyRateTarget } from "./hourly-rate.ts";

export const SetHourlyRateCommand = WorkspaceCommand(
  "billing/SetHourlyRate",
  {
    hourlyRate: HourlyRate,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("billing:write"),
    rejects: [ClientNotFoundError, ProjectNotFoundError],
    success: HourlyRate,
  }
);

export type SetHourlyRateCommand = typeof SetHourlyRateCommand.Type;

export const DeleteHourlyRateCommand = WorkspaceCommand(
  "billing/DeleteHourlyRate",
  {
    target: HourlyRateTarget,
    effectiveFrom: Schema.NullOr(CalendarDate.Schema),
  },
  {
    lane: "sync",
    access: workspaceMembersWith("billing:write"),
    rejects: [ClientNotFoundError, ProjectNotFoundError],
    success: Schema.Void,
  }
);

export type DeleteHourlyRateCommand = typeof DeleteHourlyRateCommand.Type;

export const UpdateBillingSettingsCommand = WorkspaceCommand(
  "billing/UpdateBillingSettings",
  {
    patch: BillingSettingsPatch,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("billing:write"),
    rejects: [],
    success: BillingSettings,
  }
);

export type UpdateBillingSettingsCommand =
  typeof UpdateBillingSettingsCommand.Type;
