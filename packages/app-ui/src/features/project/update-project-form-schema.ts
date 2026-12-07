import { ProjectBudgetRenewal } from "@recount/domain/budget";
import { Project } from "@recount/domain/project";
import { Schema } from "effect";

import { HourlyRateInput, ProjectBudgetInput } from "#lib/amount-input.ts";

export const UpdateProjectForm = Schema.Struct({
  clientId: Schema.toType(Project.fields.clientId),
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
  hourlyRate: HourlyRateInput,
  budget: ProjectBudgetInput,
  budgetRenewal: Schema.toType(ProjectBudgetRenewal),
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
  budgetRenewal: ProjectBudgetRenewal.cases.Never.make({}),
  color: "",
  summary: "",
};
