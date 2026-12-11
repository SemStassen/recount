import { generateUuid, SpendId } from "@recount/kernel";
import * as CalendarDate from "@recount/kernel/calendar-date";
import { Schema } from "effect";

import { Spend, SpendAmountFromString, SpendVendor } from "#spend";

export type SpendFixtureInput = Pick<Spend, "target"> &
  Partial<Omit<Spend, "amount">> & { readonly amount: string };

/** A Spend over November 2026, with defaults for everything a test or seed does not set. */
export const makeSpendFixture = ({ amount, ...spend }: SpendFixtureInput) =>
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
