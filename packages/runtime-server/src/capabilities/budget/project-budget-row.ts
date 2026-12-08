import {
  Budget,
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

export const ProjectBudgetRow = Schema.Union([
  FixedProjectBudgetRow,
  MonthlyRetainerProjectBudgetRow,
]).pipe(
  Schema.decodeTo(
    Schema.toType(ProjectBudget),
    SchemaTransformation.transform({
      decode: (row): ProjectBudget => ({
        projectId: row.projectId,
        budget:
          row.renewal === "never"
            ? Budget.cases.Fixed.make({
                amount: row.amount,
              })
            : Budget.cases.MonthlyRetainer.make({
                amount: row.amount,
                startMonth: row.retainerFirstDay,
              }),
      }),
      encode: ({ projectId, budget }) =>
        Budget.match(budget, {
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
