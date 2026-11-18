import { generateUuid, SpendId } from "@recount/kernel";
import { DateTime, Schema } from "effect";

import { Spend, SpendAmountFromString, SpendVendor } from "#spend";

export type SpendSeedInput = Pick<Spend, "target"> &
  Partial<Omit<Spend, "amount">> & { readonly amount: string };

/** A Spend over November 2026, with defaults for everything a test or seed does not set. */
export const makeSpendSeed = ({ amount, ...spend }: SpendSeedInput) =>
  Spend.make({
    id: SpendId.make(generateUuid()),
    period: {
      start: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
      end: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
    },
    amount: Schema.decodeSync(SpendAmountFromString)(amount),
    vendor: SpendVendor.make("Anthropic"),
    notes: "",
    ...spend,
  });
