import { ProjectBudgetSpec } from "@recount/domain/budget";
import { Project } from "@recount/domain/project";
import { CalendarMonth } from "@recount/kernel";
import { Schema, Struct } from "effect";

import { HourlyRateInput, ProjectBudgetInput } from "#lib/amount-input.ts";

export const BudgetKind = Schema.Literals(Struct.keys(ProjectBudgetSpec.cases));

export type BudgetKind = typeof BudgetKind.Type;

export const UpdateProjectForm = Schema.Struct({
  clientId: Schema.toType(Project.fields.clientId),
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
  hourlyRate: HourlyRateInput,
  budget: ProjectBudgetInput,
  budgetKind: BudgetKind,
  budgetStartMonth: Schema.toType(CalendarMonth),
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
  budgetKind: "Fixed",
  budgetStartMonth: CalendarMonth.make("2000-01"),
  color: "",
  summary: "",
};
