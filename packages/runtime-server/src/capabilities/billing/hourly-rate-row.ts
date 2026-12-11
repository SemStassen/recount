import {
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
} from "@recount/domain/billing";
import type { HourlyRateAmount } from "@recount/domain/billing";
import { ClientId, ProjectId } from "@recount/kernel";
import * as CalendarDate from "@recount/kernel/calendar-date";
import { Schema, SchemaTransformation } from "effect";

export const HourlyRateKeyColumns = Schema.Struct({
  projectId: Schema.NullOr(ProjectId),
  clientId: Schema.NullOr(ClientId),
  effectiveFrom: Schema.NullOr(CalendarDate.Schema),
});

export type HourlyRateKeyColumns = typeof HourlyRateKeyColumns.Type;

export function hourlyRateTargetColumns(target: HourlyRateTarget) {
  return HourlyRateTarget.match(target, {
    Client: ({ clientId }) => ({ projectId: null, clientId }),
    Project: ({ projectId }) => ({ projectId, clientId: null }),
  });
}

const RawHourlyRateRow = Schema.Union([
  Schema.Struct({
    projectId: ProjectId,
    clientId: Schema.Null,
    effectiveFrom: Schema.NullOr(CalendarDate.Schema),
    amount: Schema.NullOr(HourlyRateAmountFromString),
  }),
  Schema.Struct({
    projectId: Schema.Null,
    clientId: ClientId,
    effectiveFrom: Schema.NullOr(CalendarDate.Schema),
    amount: Schema.NullOr(HourlyRateAmountFromString),
  }),
]);

type ValidHourlyRateRow = typeof RawHourlyRateRow.Type &
  (
    | { readonly effectiveFrom: null; readonly amount: HourlyRateAmount }
    | {
        readonly effectiveFrom: CalendarDate.CalendarDate;
        readonly amount: HourlyRateAmount | null;
      }
  );

export const HourlyRateRow = RawHourlyRateRow.pipe(
  Schema.refine(
    (row): row is ValidHourlyRateRow =>
      row.effectiveFrom !== null || row.amount !== null
  ),
  Schema.decodeTo(
    Schema.toType(HourlyRate),
    SchemaTransformation.transform({
      decode: (row): HourlyRate => {
        const target =
          row.projectId === null
            ? HourlyRateTarget.cases.Client.make({ clientId: row.clientId })
            : HourlyRateTarget.cases.Project.make({ projectId: row.projectId });

        return row.effectiveFrom === null
          ? { target, effectiveFrom: null, amount: row.amount }
          : { target, effectiveFrom: row.effectiveFrom, amount: row.amount };
      },
      encode: ({ target, effectiveFrom, amount }): ValidHourlyRateRow =>
        HourlyRateTarget.match(target, {
          Client: ({ clientId }) =>
            effectiveFrom === null
              ? { projectId: null, clientId, effectiveFrom: null, amount }
              : { projectId: null, clientId, effectiveFrom, amount },
          Project: ({ projectId }) =>
            effectiveFrom === null
              ? { projectId, clientId: null, effectiveFrom: null, amount }
              : { projectId, clientId: null, effectiveFrom, amount },
        }),
    })
  )
);
