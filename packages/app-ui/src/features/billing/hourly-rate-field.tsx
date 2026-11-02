import {
  HourlyRateAmountFromString,
  ownHourlyRate,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import type {
  CurrencyCode,
  HourlyRate,
  HourlyRateAmount,
  HourlyRateTarget,
} from "@recount/domain/billing";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@recount/ui/input-group";
import { BigDecimal, Schema, SchemaTransformation } from "effect";

import { FormField, useFieldContext } from "#components/app-form.tsx";
import type { FormFieldProps } from "#components/app-form.tsx";
import { currencySymbol } from "#lib/utils/money-format.ts";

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
  const current = ownHourlyRate(hourlyRates, target);

  const isUnchanged =
    current === null || amount === null
      ? current === amount
      : BigDecimal.equals(current, amount);

  return isUnchanged
    ? []
    : [SetHourlyRateCommand.make({ input: { target, amount } })];
}

interface HourlyRateFieldProps extends FormFieldProps {
  currency: CurrencyCode;
  /** The rate that applies while the field is empty. */
  placeholder?: string;
}

/** Renders inside `form.AppField` for a field of `HourlyRateInput`. */
export function HourlyRateField({
  currency,
  placeholder,
  ...props
}: HourlyRateFieldProps) {
  const field = useFieldContext<string>();

  return (
    <FormField {...props}>
      <InputGroup>
        <InputGroupAddon>
          <InputGroupText>{currencySymbol(currency)}</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput
          name={field.name}
          placeholder={placeholder}
          value={field.state.value}
          onChange={(event) => {
            field.handleChange(event.target.value);
          }}
          onBlur={field.handleBlur}
        />
        <InputGroupAddon align="inlineEnd">
          <InputGroupText>per hour</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </FormField>
  );
}
