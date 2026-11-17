import { MoneyAmountFromString } from "@recount/domain/billing";
import { Spend, SpendTarget } from "@recount/domain/spend";
import { ProjectId, WorkspaceMemberId } from "@recount/kernel";
import { Schema, SchemaTransformation } from "effect";

const spendColumns = {
  id: Spend.fields.id,
  periodStart: Schema.DateTimeUtcFromDate,
  periodEnd: Schema.DateTimeUtcFromDate,
  amount: MoneyAmountFromString,
  vendor: Spend.fields.vendor,
  notes: Schema.String,
};

/** A row stores the target as two columns, exactly one of them set, and the period as two timestamps. */
export const SpendRow = Schema.Union([
  Schema.Struct({
    ...spendColumns,
    projectId: ProjectId,
    workspaceMemberId: Schema.Null,
  }),
  Schema.Struct({
    ...spendColumns,
    projectId: Schema.Null,
    workspaceMemberId: WorkspaceMemberId,
  }),
]).pipe(
  Schema.decodeTo(
    Schema.toType(Spend),
    SchemaTransformation.transform({
      decode: (row): Spend => ({
        id: row.id,
        target:
          row.projectId === null
            ? SpendTarget.cases.WorkspaceMember.make({
                workspaceMemberId: row.workspaceMemberId,
              })
            : SpendTarget.cases.Project.make({ projectId: row.projectId }),
        period: { start: row.periodStart, end: row.periodEnd },
        amount: row.amount,
        vendor: row.vendor,
        notes: row.notes,
      }),
      encode: ({ target, period, ...spend }) => ({
        ...spend,
        ...SpendTarget.match(target, {
          Project: ({ projectId }) => ({
            projectId,
            workspaceMemberId: null,
          }),
          WorkspaceMember: ({ workspaceMemberId }) => ({
            projectId: null,
            workspaceMemberId,
          }),
        }),
        periodStart: period.start,
        periodEnd: period.end,
      }),
    })
  )
);
