import {
  CostRate,
  CostRateTarget,
  HourlyRateAmountFromString,
} from "@recount/domain/billing";
import { WorkspaceMemberId } from "@recount/kernel";
import { Schema, SchemaTransformation } from "effect";

/** A row stores its target as a nullable column: not set means the Workspace. */
export const CostRateTargetColumns = Schema.Struct({
  workspaceMemberId: Schema.NullOr(WorkspaceMemberId),
});

export type CostRateTargetColumns = typeof CostRateTargetColumns.Type;

export const CostRateRow = Schema.Struct({
  ...CostRateTargetColumns.fields,
  amount: HourlyRateAmountFromString,
}).pipe(
  Schema.decodeTo(
    Schema.toType(CostRate),
    SchemaTransformation.transform({
      decode: ({ workspaceMemberId, amount }): CostRate => ({
        target:
          workspaceMemberId === null
            ? CostRateTarget.cases.Workspace.make({})
            : CostRateTarget.cases.WorkspaceMember.make({ workspaceMemberId }),
        amount,
      }),
      encode: ({ target, amount }) => ({
        ...costRateTargetColumns(target),
        amount,
      }),
    })
  )
);

export function costRateTargetColumns(
  target: CostRateTarget
): CostRateTargetColumns {
  return CostRateTarget.match(target, {
    Workspace: () => ({ workspaceMemberId: null }),
    WorkspaceMember: ({ workspaceMemberId }) => ({ workspaceMemberId }),
  });
}
