import type { CurrencyCode } from "@recount/domain/billing";
import { Project } from "@recount/domain/project";
import { Schema } from "effect";

import { makeAmountInputs } from "#lib/amount-input.ts";

export function makeUpdateProjectForm(currency: CurrencyCode) {
  const { HourlyRateInput, ProjectBudgetInput } = makeAmountInputs(currency);

  return Schema.Struct({
    clientId: Project.fields.clientId,
    name: Project.fields.name,
    isBillable: Project.fields.isBillable,
    hourlyRate: HourlyRateInput,
    budget: ProjectBudgetInput,
    color: Project.fields.color,
    summary: Project.fields.summary,
  });
}

export type UpdateProjectFormValues = ReturnType<
  typeof makeUpdateProjectForm
>["Encoded"];

export const emptyUpdateProjectFormValues: UpdateProjectFormValues = {
  clientId: null,
  name: "",
  isBillable: false,
  hourlyRate: "",
  budget: "",
  color: "",
  summary: "",
};
