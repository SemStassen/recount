import {
  ProjectBudget,
  ProjectBudgetAmountFromString,
} from "@recount/domain/budget";
import {
  CalendarDate,
  CalendarMonth,
  calendarMonthFromDate,
  ProjectId,
} from "@recount/kernel";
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

const RetainerFirstDayColumn = CalendarDate.check(
  Schema.makeFilter((day: string) => day.endsWith("-01"))
).pipe(
  Schema.decodeTo(
    Schema.toType(CalendarMonth),
    SchemaTransformation.transform({
      decode: calendarMonthFromDate,
      encode: (month) => CalendarDate.make(`${month}-01`),
    })
  )
);

const MonthlyRetainerProjectBudgetRow = Schema.Struct({
  ...ProjectBudgetRowFields.fields,
  renewal: Schema.Literal("monthly"),
  retainerFirstDay: RetainerFirstDayColumn,
});

const ProjectBudgetEntry = Schema.Struct({
  projectId: ProjectId,
  budget: Schema.toType(ProjectBudget),
});

export const ProjectBudgetRow = Schema.Union([
  FixedProjectBudgetRow,
  MonthlyRetainerProjectBudgetRow,
]).pipe(
  Schema.decodeTo(
    Schema.toType(ProjectBudgetEntry),
    SchemaTransformation.transform({
      decode: (row): typeof ProjectBudgetEntry.Type => ({
        projectId: row.projectId,
        budget:
          row.renewal === "never"
            ? ProjectBudget.cases.Fixed.make({
                amount: row.amount,
              })
            : ProjectBudget.cases.MonthlyRetainer.make({
                amount: row.amount,
                startMonth: row.retainerFirstDay,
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
            retainerFirstDay: startMonth,
          }),
        }),
    })
  )
);
