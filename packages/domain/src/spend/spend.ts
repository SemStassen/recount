import { ProjectId, SpendId, WorkspaceMemberId } from "@recount/kernel";
import * as CalendarDateRange from "@recount/kernel/calendar-date-range";
import { BigDecimal, Schema } from "effect";

import { MoneyAmount } from "#billing";

export const SpendTarget = Schema.TaggedUnion({
  Project: { projectId: ProjectId },
  WorkspaceMember: {
    workspaceMemberId: WorkspaceMemberId,
  },
});

export type SpendTarget = typeof SpendTarget.Type;

const SpendAmount = MoneyAmount.check(
  Schema.isGreaterThanBigDecimal(BigDecimal.fromBigInt(0n), {
    message: "Use an amount above 0",
  })
).pipe(Schema.brand("SpendAmount"));

export type SpendAmount = typeof SpendAmount.Type;

export const SpendAmountFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(SpendAmount)
);

export const SpendVendor = Schema.Trim.check(Schema.isMinLength(1)).pipe(
  Schema.brand("SpendVendor")
);

export type SpendVendor = typeof SpendVendor.Type;

export const Spend = Schema.Struct({
  id: SpendId,
  target: SpendTarget,
  /** Both days count, in the Workspace time zone. */
  period: CalendarDateRange.Schema,
  amount: SpendAmount,
  vendor: SpendVendor,
  notes: Schema.Trim,
}).annotate({ identifier: "Spend" });

export type Spend = typeof Spend.Type;

export const SpendPatch = Schema.Struct({
  target: Schema.optionalKey(Spend.fields.target),
  period: Schema.optionalKey(Spend.fields.period),
  amount: Schema.optionalKey(Spend.fields.amount),
  vendor: Schema.optionalKey(Spend.fields.vendor),
  notes: Schema.optionalKey(Spend.fields.notes),
});

export type SpendPatch = typeof SpendPatch.Type;
