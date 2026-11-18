import {
  Spend,
  SpendAmountFromString,
  SpendTarget,
} from "@recount/domain/spend";
import { ProjectId, WorkspaceMemberId } from "@recount/kernel";
import { Schema, SchemaTransformation } from "effect";

const SpendRowFields = Schema.Struct({
  id: Spend.fields.id,
  periodFirstDay: Spend.fields.period.fields.firstDay,
  periodLastDay: Spend.fields.period.fields.lastDay,
  amount: SpendAmountFromString,
  vendor: Spend.fields.vendor,
  notes: Spend.fields.notes,
});

export const SpendRow = Schema.Union([
  Schema.Struct({
    ...SpendRowFields.fields,
    projectId: ProjectId,
    workspaceMemberId: Schema.Null,
  }),
  Schema.Struct({
    ...SpendRowFields.fields,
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
        period: { firstDay: row.periodFirstDay, lastDay: row.periodLastDay },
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
        periodFirstDay: period.firstDay,
        periodLastDay: period.lastDay,
      }),
    })
  )
);
