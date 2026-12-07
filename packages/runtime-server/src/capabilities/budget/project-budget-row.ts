import {
  ProjectBudget,
  ProjectBudgetAmountFromString,
  ProjectBudgetRenewal,
  RetainerFirstDay,
} from "@recount/domain/budget";
import { Schema, SchemaTransformation } from "effect";

const ProjectBudgetRowFields = Schema.Struct({
  projectId: ProjectBudget.fields.projectId,
  amount: ProjectBudgetAmountFromString,
});

const NeverRenewingProjectBudgetRow = Schema.Struct({
  ...ProjectBudgetRowFields.fields,
  renewal: Schema.Literal("never"),
  retainerFirstDay: Schema.Null,
});

const MonthlyRenewingProjectBudgetRow = Schema.Struct({
  ...ProjectBudgetRowFields.fields,
  renewal: Schema.Literal("monthly"),
  retainerFirstDay: RetainerFirstDay,
});

export const ProjectBudgetRow = Schema.Union([
  NeverRenewingProjectBudgetRow,
  MonthlyRenewingProjectBudgetRow,
]).pipe(
  Schema.decodeTo(
    Schema.toType(ProjectBudget),
    SchemaTransformation.transform({
      decode: (row): ProjectBudget => ({
        projectId: row.projectId,
        amount: row.amount,
        renewal:
          row.renewal === "never"
            ? ProjectBudgetRenewal.cases.Never.make({})
            : ProjectBudgetRenewal.cases.Monthly.make({
                retainerFirstDay: row.retainerFirstDay,
              }),
      }),
      encode: ({ projectId, amount, renewal }) =>
        ProjectBudgetRenewal.match(renewal, {
          Never: (): typeof NeverRenewingProjectBudgetRow.Type => ({
            projectId,
            amount,
            renewal: "never",
            retainerFirstDay: null,
          }),
          Monthly: ({
            retainerFirstDay,
          }): typeof MonthlyRenewingProjectBudgetRow.Type => ({
            projectId,
            amount,
            renewal: "monthly",
            retainerFirstDay,
          }),
        }),
    })
  )
);
