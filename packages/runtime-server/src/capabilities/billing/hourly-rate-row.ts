import {
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
} from "@recount/domain/billing";
import { ClientId, ProjectId } from "@recount/kernel";
import { Schema, SchemaTransformation } from "effect";

/** A row stores its target as nullable columns: neither means the Workspace. */
export const HourlyRateTargetColumns = Schema.Struct({
  projectId: Schema.NullOr(ProjectId),
  clientId: Schema.NullOr(ClientId),
});

export type HourlyRateTargetColumns = typeof HourlyRateTargetColumns.Type;

export function hourlyRateTargetColumns(
  target: HourlyRateTarget
): HourlyRateTargetColumns {
  return HourlyRateTarget.match(target, {
    Workspace: () => ({ projectId: null, clientId: null }),
    Client: ({ clientId }) => ({ projectId: null, clientId }),
    Project: ({ projectId }) => ({ projectId, clientId: null }),
  });
}

export const HourlyRateRow = Schema.Struct({
  ...HourlyRateTargetColumns.fields,
  amount: HourlyRateAmountFromString,
}).pipe(
  Schema.decodeTo(
    Schema.toType(HourlyRate),
    SchemaTransformation.transform({
      decode: ({ projectId, clientId, amount }): HourlyRate => {
        if (projectId !== null) {
          return {
            target: HourlyRateTarget.cases.Project.make({ projectId }),
            amount,
          };
        }

        if (clientId !== null) {
          return {
            target: HourlyRateTarget.cases.Client.make({ clientId }),
            amount,
          };
        }

        return { target: HourlyRateTarget.cases.Workspace.make({}), amount };
      },
      encode: ({ target, amount }) => ({
        ...hourlyRateTargetColumns(target),
        amount,
      }),
    })
  )
);
