import { Effect, Schema } from "effect";

import { CurrencyCode } from "./currency.ts";

export const BillingSettings = Schema.Struct({
  currency: CurrencyCode.pipe(
    Schema.withConstructorDefault(Effect.succeed(CurrencyCode.make("EUR")))
  ),
}).annotate({ identifier: "BillingSettings" });

export type BillingSettings = typeof BillingSettings.Type;

// Not the entity field: its constructor default would fill a Patch that leaves it out.
export const BillingSettingsPatch = Schema.Struct({
  currency: Schema.optionalKey(CurrencyCode),
});

export type BillingSettingsPatch = typeof BillingSettingsPatch.Type;
