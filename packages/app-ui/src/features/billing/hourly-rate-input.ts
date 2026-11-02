import { HourlyRateAmountFromString } from "@recount/domain/billing";
import { Schema, SchemaTransformation } from "effect";

/** The text of an hourly rate field. Empty text means no rate of its own. */
export const HourlyRateInput = Schema.Trim.check(
  Schema.isPattern(/^(?:\d+(?:\.\d+)?)?$/u, {
    message: "Enter an amount such as 85.50",
  })
).pipe(
  Schema.decodeTo(
    Schema.Union([
      Schema.Literal("").pipe(
        Schema.decodeTo(
          Schema.Null,
          SchemaTransformation.transform({
            decode: () => null,
            encode: () => "" as const,
          })
        )
      ),
      HourlyRateAmountFromString,
    ])
  )
);
