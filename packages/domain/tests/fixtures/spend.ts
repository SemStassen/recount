import { CalendarDate, generateUuid, SpendId } from "@recount/kernel";
import { Schema } from "effect";

import { Spend, SpendAmountFromString, SpendVendor } from "#spend";

/** A Spend over November 2026, for tests that set only what they assert on. */
export const makeSpendFixture = ({
  amount,
  ...spend
}: Pick<Spend, "target"> &
  Partial<Omit<Spend, "amount">> & { readonly amount: string }) =>
  Spend.make({
    id: SpendId.make(generateUuid()),
    period: {
      firstDay: CalendarDate.make("2026-11-01"),
      lastDay: CalendarDate.make("2026-11-30"),
    },
    amount: Schema.decodeSync(SpendAmountFromString)(amount),
    vendor: SpendVendor.make("Anthropic"),
    notes: "",
    ...spend,
  });
