import {
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
} from "@recount/domain/billing";
import { ClientId, ProjectId } from "@recount/kernel";
import { Schema, SchemaTransformation } from "effect";

/** A row stores its target as nullable columns, with exactly one set. */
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

function decodeHourlyRateTarget(
  projectId: ProjectId | null,
  clientId: ClientId | null
): HourlyRateTarget {
  if (projectId !== null) {
    return HourlyRateTarget.cases.Project.make({ projectId });
  }

  if (clientId !== null) {
    return HourlyRateTarget.cases.Client.make({ clientId });
  }

  // Database check hourly_rates_one_target_check guarantees one target column is set.
  throw new Error("Hourly rate row has neither projectId nor clientId");
}

export const HourlyRateRow = Schema.Struct({
  ...HourlyRateTargetColumns.fields,
  amount: HourlyRateAmountFromString,
}).pipe(
  Schema.decodeTo(
    Schema.toType(HourlyRate),
    SchemaTransformation.transform({
      decode: ({ projectId, clientId, amount }): HourlyRate => ({
        target: decodeHourlyRateTarget(projectId, clientId),
        amount,
      }),
      encode: ({ target, amount }) => ({
        ...hourlyRateTargetColumns(target),
        amount,
      }),
    })
  )
);
