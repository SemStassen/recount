import { membersWith, ProjectId, TaggedCommand } from "@recount/kernel";
import { Schema } from "effect";

import { ClientNotFoundError } from "#client";
import { ProjectNotFoundError } from "#project";
import { WorkspaceMemberNotFoundError } from "#workspace-member";

import { BillingSettingsPatch } from "./billing-settings.ts";
import { CostRateTarget } from "./cost-rate.ts";
import { HourlyRateAmount, HourlyRateTarget } from "./hourly-rate.ts";
import { ProjectBudgetAmount } from "./project-budget.ts";

export const SetHourlyRateCommand = TaggedCommand(
  "billing/SetHourlyRate",
  {
    target: HourlyRateTarget,
    amount: Schema.NullOr(HourlyRateAmount),
  },
  {
    access: membersWith("manageBilling"),
    rejects: [ClientNotFoundError, ProjectNotFoundError],
  }
);

export type SetHourlyRateCommand = typeof SetHourlyRateCommand.Type;

export const UpdateBillingSettingsCommand = TaggedCommand(
  "billing/UpdateBillingSettings",
  {
    patch: BillingSettingsPatch,
  },
  { access: membersWith("manageBilling"), rejects: [] }
);

export type UpdateBillingSettingsCommand =
  typeof UpdateBillingSettingsCommand.Type;

export const SetCostRateCommand = TaggedCommand(
  "billing/SetCostRate",
  {
    target: CostRateTarget,
    amount: Schema.NullOr(HourlyRateAmount),
  },
  {
    access: membersWith("manageBilling"),
    rejects: [WorkspaceMemberNotFoundError],
  }
);

export type SetCostRateCommand = typeof SetCostRateCommand.Type;

export const SetProjectBudgetCommand = TaggedCommand(
  "billing/SetProjectBudget",
  {
    projectId: ProjectId,
    amount: Schema.NullOr(ProjectBudgetAmount),
  },
  {
    access: membersWith("manageBilling"),
    rejects: [ProjectNotFoundError],
  }
);

export type SetProjectBudgetCommand = typeof SetProjectBudgetCommand.Type;
