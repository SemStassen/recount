import { CalendarDate, ProjectId } from "@recount/kernel";
import { BigDecimal, Schema } from "effect";

import { MoneyAmount } from "#billing";

export const ProjectBudgetAmount = MoneyAmount.check(
  Schema.isGreaterThanBigDecimal(BigDecimal.fromBigInt(0n), {
    message: "Use an amount above 0",
  })
).pipe(Schema.brand("ProjectBudgetAmount"));

export type ProjectBudgetAmount = typeof ProjectBudgetAmount.Type;

export const ProjectBudgetAmountFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(ProjectBudgetAmount)
);

export const RetainerFirstDay = CalendarDate.check(
  Schema.makeFilter((day: string) => day.endsWith("-01"), {
    message: "Start on the first day of a month",
  }),
  Schema.makeFilter((day: string) => day >= "2000-01-01", {
    message: "Start in 2000 or later",
  })
).pipe(Schema.brand("RetainerFirstDay"));

export type RetainerFirstDay = typeof RetainerFirstDay.Type;

export const ProjectBudgetRenewal = Schema.TaggedUnion({
  /** One total for the whole Project. */
  Never: {},
  /** A Retainer: every calendar month in the Workspace Time Zone starts again with the full amount. */
  Monthly: {
    /** The first day of the Retainer's first Retainer Period. */
    retainerFirstDay: RetainerFirstDay,
  },
});

export type ProjectBudgetRenewal = typeof ProjectBudgetRenewal.Type;

export const ProjectBudget = Schema.Struct({
  projectId: ProjectId,
  amount: ProjectBudgetAmount,
  renewal: ProjectBudgetRenewal,
});

export type ProjectBudget = typeof ProjectBudget.Type;
