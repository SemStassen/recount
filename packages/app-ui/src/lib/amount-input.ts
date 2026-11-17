import {
  BillingSettings,
  currencyMinorUnits,
  HourlyRateAmountFromString,
} from "@recount/domain/billing";
import type { CurrencyCode } from "@recount/domain/billing";
import { ProjectBudgetAmountFromString } from "@recount/domain/budget";
import { Option, Schema, SchemaTransformation } from "effect";

type AmountInputs = ReturnType<typeof buildAmountInputs>;

const amountInputsByCurrency = new Map<CurrencyCode, AmountInputs>();

/** The codecs of the amount fields for one currency, made on first use. */
export function makeAmountInputs(currency: CurrencyCode): AmountInputs {
  const existing = amountInputsByCurrency.get(currency);

  if (existing !== undefined) {
    return existing;
  }

  const amountInputs = buildAmountInputs(currency);
  amountInputsByCurrency.set(currency, amountInputs);

  return amountInputs;
}

/** The currency of a form's amount fields. Without billing access they are hidden and stay empty, so the default reads them. */
export function amountFieldCurrency(
  billing: Option.Option<{ readonly settings: BillingSettings }>
): CurrencyCode {
  return Option.match(billing, {
    onNone: () => BillingSettings.make({}).currency,
    onSome: ({ settings }) => settings.currency,
  });
}

const EmptyAsNull = Schema.Literal("").pipe(
  Schema.decodeTo(
    Schema.Null,
    SchemaTransformation.transform({
      decode: () => null,
      encode: () => "" as const,
    })
  )
);

function buildAmountInputs(currency: CurrencyCode) {
  const minorUnits = currencyMinorUnits(currency);

  // A dot or a comma, with at most the currency's decimals, so "1.000" in euros is refused instead of read as 1.
  const decimals = minorUnits === 0 ? "" : `(?:[.,]\\d{1,${minorUnits}})?`;

  const AmountText = Schema.Trim.check(
    Schema.isPattern(new RegExp(`^(?:\\d+${decimals})?$`, "u"), {
      message: `Enter an amount such as ${(85.5).toFixed(minorUnits)}`,
    })
  ).pipe(
    Schema.decodeTo(
      Schema.String,
      SchemaTransformation.transform({
        decode: (amount) => amount.replace(",", "."),
        encode: (amount) => amount,
      })
    )
  );

  return {
    HourlyRateInput: AmountText.pipe(
      Schema.decodeTo(Schema.Union([EmptyAsNull, HourlyRateAmountFromString]))
    ),
    ProjectBudgetInput: AmountText.pipe(
      Schema.decodeTo(
        Schema.Union([EmptyAsNull, ProjectBudgetAmountFromString])
      )
    ),
  };
}
