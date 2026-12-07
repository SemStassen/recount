import { RetainerFirstDay } from "@recount/domain/budget";
import { Project } from "@recount/domain/project";
import { Schema } from "effect";

import { HourlyRateInput, ProjectBudgetInput } from "#lib/amount-input.ts";

export const BudgetRenews = Schema.Literals(["never", "monthly"]);

export type BudgetRenews = typeof BudgetRenews.Type;

export const UpdateProjectForm = Schema.Struct({
  clientId: Schema.toType(Project.fields.clientId),
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
  hourlyRate: HourlyRateInput,
  budget: ProjectBudgetInput,
  budgetRenews: BudgetRenews,
  budgetFirstMonth: Schema.toType(RetainerFirstDay),
  color: Project.fields.color,
  summary: Project.fields.summary,
});

export type UpdateProjectFormValues = typeof UpdateProjectForm.Encoded;

export const emptyUpdateProjectFormValues: UpdateProjectFormValues = {
  clientId: null,
  name: "",
  isBillable: false,
  hourlyRate: "",
  budget: "",
  budgetRenews: "never",
  budgetFirstMonth: RetainerFirstDay.make("1970-01-01"),
  color: "",
  summary: "",
};
