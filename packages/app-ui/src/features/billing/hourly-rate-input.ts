import {
  HourlyRateAmountFromString,
  ownHourlyRate,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import type {
  HourlyRate,
  HourlyRateAmount,
  HourlyRateTarget,
} from "@recount/domain/billing";
import { Equal, Schema, SchemaTransformation } from "effect";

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

/** What a save pushes for a rate field: nothing when the target's own rate is unchanged. */
export function makeSetHourlyRateCommands(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget,
  amount: HourlyRateAmount | null
): ReadonlyArray<SetHourlyRateCommand> {
  return Equal.equals(ownHourlyRate(hourlyRates, target), amount)
    ? []
    : [SetHourlyRateCommand.make({ input: { target, amount } })];
}
