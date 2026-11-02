import { Effect, Schema } from "effect";

import { CurrencyCode } from "./currency.ts";

export const BillingSettings = Schema.Struct({
  currency: CurrencyCode.pipe(
    Schema.withConstructorDefault(Effect.succeed(CurrencyCode.make("EUR")))
  ),
});

export type BillingSettings = typeof BillingSettings.Type;

export const BillingSettingsPatch = Schema.Struct({
  currency: Schema.optionalKey(CurrencyCode),
});

export type BillingSettingsPatch = typeof BillingSettingsPatch.Type;
