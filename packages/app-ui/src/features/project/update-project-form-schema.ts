import { ProjectBudgetRenewal, RetainerFirstDay } from "@recount/domain/budget";
import { Project } from "@recount/domain/project";
import { Schema, Struct } from "effect";

import { HourlyRateInput, ProjectBudgetInput } from "#lib/amount-input.ts";

export const BudgetRenewal = Schema.Literals(
  Struct.keys(ProjectBudgetRenewal.cases)
);

export type BudgetRenewal = typeof BudgetRenewal.Type;

export const UpdateProjectForm = Schema.Struct({
  clientId: Schema.toType(Project.fields.clientId),
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
  hourlyRate: HourlyRateInput,
  budget: ProjectBudgetInput,
  budgetRenewal: BudgetRenewal,
  budgetRetainerFirstDay: Schema.toType(RetainerFirstDay),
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
  budgetRenewal: "Never",
  budgetRetainerFirstDay: RetainerFirstDay.make("2000-01-01"),
  color: "",
  summary: "",
};
