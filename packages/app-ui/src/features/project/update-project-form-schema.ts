import { ProjectBudget } from "@recount/domain/budget";
import { Project } from "@recount/domain/project";
import * as CalendarMonth from "@recount/kernel/calendar-month";
import { Schema, Struct } from "effect";

import { ProjectBudgetInput } from "#lib/amount-input.ts";

const BudgetKind = Schema.Literals(Struct.keys(ProjectBudget.cases));

export const UpdateProjectForm = Schema.Struct({
  clientId: Schema.toType(Project.fields.clientId),
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
  budget: ProjectBudgetInput,
  budgetKind: BudgetKind,
  budgetStartMonth: Schema.toType(CalendarMonth.Schema),
  color: Project.fields.color,
  summary: Project.fields.summary,
});

export type UpdateProjectFormValues = typeof UpdateProjectForm.Encoded;

export const emptyUpdateProjectFormValues: UpdateProjectFormValues = {
  clientId: null,
  name: "",
  isBillable: false,
  budget: "",
  budgetKind: "Fixed",
  budgetStartMonth: CalendarMonth.make("2000-01"),
  color: "",
  summary: "",
};
