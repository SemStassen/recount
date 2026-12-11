import {
  ProjectBudget,
  ProjectBudgetAmountFromString,
} from "@recount/domain/budget";
import { ProjectId } from "@recount/kernel";
import * as CalendarDate from "@recount/kernel/calendar-date";
import * as CalendarMonth from "@recount/kernel/calendar-month";
import { Schema, SchemaTransformation } from "effect";

const ProjectBudgetRowFields = Schema.Struct({
  projectId: ProjectId,
  amount: ProjectBudgetAmountFromString,
});

const FixedProjectBudgetRow = Schema.Struct({
  ...ProjectBudgetRowFields.fields,
  renewal: Schema.Literal("never"),
  retainerFirstDay: Schema.Null,
});

const MonthlyRetainerProjectBudgetRow = Schema.Struct({
  ...ProjectBudgetRowFields.fields,
  renewal: Schema.Literal("monthly"),
  retainerFirstDay: CalendarDate.Schema.check(
    Schema.makeFilter((day: string) => day.endsWith("-01"))
  ),
});

export const ProjectBudgetRow = Schema.Union([
  FixedProjectBudgetRow,
  MonthlyRetainerProjectBudgetRow,
]).pipe(
  Schema.decodeTo(
    Schema.toType(
      Schema.Struct({
        projectId: ProjectId,
        budget: Schema.toType(ProjectBudget),
      })
    ),
    SchemaTransformation.transform({
      decode: (row) => ({
        projectId: row.projectId,
        budget:
          row.renewal === "never"
            ? ProjectBudget.cases.Fixed.make({
                amount: row.amount,
              })
            : ProjectBudget.cases.MonthlyRetainer.make({
                amount: row.amount,
                startMonth: CalendarMonth.fromDate(row.retainerFirstDay),
              }),
      }),
      encode: ({ projectId, budget }) =>
        ProjectBudget.match(budget, {
          Fixed: ({ amount }): typeof FixedProjectBudgetRow.Type => ({
            projectId,
            amount,
            renewal: "never",
            retainerFirstDay: null,
          }),
          MonthlyRetainer: ({
            amount,
            startMonth,
          }): typeof MonthlyRetainerProjectBudgetRow.Type => ({
            projectId,
            amount,
            renewal: "monthly",
            retainerFirstDay: CalendarDate.make(`${startMonth}-01`),
          }),
        }),
    })
  )
);
