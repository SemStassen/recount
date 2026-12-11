import {
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
} from "@recount/domain/billing";
import { ClientId, ProjectId } from "@recount/kernel";
import { Schema, SchemaTransformation } from "effect";

export const HourlyRateTargetColumns = Schema.Struct({
  projectId: Schema.NullOr(ProjectId),
  clientId: Schema.NullOr(ClientId),
});

export type HourlyRateTargetColumns = typeof HourlyRateTargetColumns.Type;

export function hourlyRateTargetColumns(
  target: HourlyRateTarget
): HourlyRateTargetColumns {
  return HourlyRateTarget.match(target, {
    Client: ({ clientId }) => ({ projectId: null, clientId }),
    Project: ({ projectId }) => ({ projectId, clientId: null }),
  });
}

export const HourlyRateRow = Schema.Union([
  Schema.Struct({
    projectId: ProjectId,
    clientId: Schema.Null,
    amount: HourlyRateAmountFromString,
  }),
  Schema.Struct({
    projectId: Schema.Null,
    clientId: ClientId,
    amount: HourlyRateAmountFromString,
  }),
]).pipe(
  Schema.decodeTo(
    Schema.toType(HourlyRate),
    SchemaTransformation.transform({
      decode: (row): HourlyRate => ({
        target:
          row.projectId === null
            ? HourlyRateTarget.cases.Client.make({ clientId: row.clientId })
            : HourlyRateTarget.cases.Project.make({ projectId: row.projectId }),
        amount: row.amount,
      }),
      encode: ({ target, amount }) =>
        HourlyRateTarget.match(target, {
          Client: ({ clientId }) => ({ projectId: null, clientId, amount }),
          Project: ({ projectId }) => ({ projectId, clientId: null, amount }),
        }),
    })
  )
);
