import { Schema } from "effect";

import { CurrencyCode } from "./currency.ts";

export const BillingSettings = Schema.Struct({
  currency: CurrencyCode,
});

export type BillingSettings = typeof BillingSettings.Type;

export const BillingSettingsPatch = Schema.Struct({
  currency: Schema.optionalKey(BillingSettings.fields.currency),
});

export type BillingSettingsPatch = typeof BillingSettingsPatch.Type;
