import {
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
} from "@recount/domain/billing";
import { CalendarDate, ClientId, ProjectId } from "@recount/kernel";
import { Schema, SchemaTransformation } from "effect";

/** A row stores its target as nullable columns, with exactly one set. */
export const HourlyRateTargetColumns = Schema.Struct({
  projectId: Schema.NullOr(ProjectId),
  clientId: Schema.NullOr(ClientId),
});

export type HourlyRateTargetColumns = typeof HourlyRateTargetColumns.Type;

export const HourlyRateKeyColumns = Schema.Struct({
  ...HourlyRateTargetColumns.fields,
  effectiveFrom: Schema.NullOr(CalendarDate),
});

export type HourlyRateKeyColumns = typeof HourlyRateKeyColumns.Type;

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
  effectiveFrom: Schema.NullOr(CalendarDate),
  amount: Schema.NullOr(HourlyRateAmountFromString),
}).pipe(
  Schema.decodeTo(
    Schema.toType(HourlyRate),
    SchemaTransformation.transform({
      decode: ({ projectId, clientId, effectiveFrom, amount }): HourlyRate => {
        const target = decodeHourlyRateTarget(projectId, clientId);

        if (effectiveFrom === null && amount !== null) {
          return { target, effectiveFrom: null, amount };
        }

        if (effectiveFrom !== null) {
          return { target, effectiveFrom, amount };
        }

        // Database check hourly_rates_effective_from_required_when_cleared_check prevents null/null.
        throw new Error("Hourly rate row has neither effectiveFrom nor amount");
      },
      encode: ({ target, effectiveFrom, amount }) => ({
        ...hourlyRateTargetColumns(target),
        effectiveFrom,
        amount,
      }),
    })
  )
);
