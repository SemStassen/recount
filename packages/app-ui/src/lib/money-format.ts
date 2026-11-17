import { currencyMinorUnits, roundToCurrency } from "@recount/domain/billing";
import type { CurrencyCode } from "@recount/domain/billing";
import { BigDecimal } from "effect";

type MoneyFormat = ReturnType<typeof buildMoneyFormat>;

const moneyFormatByCurrency = new Map<CurrencyCode, MoneyFormat>();

/** One set of formatters for each currency, made on first use. */
export function makeMoneyFormat(currency: CurrencyCode): MoneyFormat {
  const existing = moneyFormatByCurrency.get(currency);

  if (existing !== undefined) {
    return existing;
  }

  const moneyFormat = buildMoneyFormat(currency);
  moneyFormatByCurrency.set(currency, moneyFormat);

  return moneyFormat;
}

function buildMoneyFormat(currency: CurrencyCode) {
  const numberFormat = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
  });

  const digits = currencyMinorUnits(currency);

  const decimalFormat = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  });

  // Round as a decimal first, so the float that Intl formats cannot change a shown digit.
  const toRoundedNumber = (amount: BigDecimal.BigDecimal) =>
    BigDecimal.toNumberUnsafe(roundToCurrency(amount, currency));

  const format = (amount: BigDecimal.BigDecimal) =>
    numberFormat.format(toRoundedNumber(amount));

  return {
    format,
    formatHourlyRate: (amount: BigDecimal.BigDecimal) => `${format(amount)}/h`,
    /** A plain amount such as `1234.50`, for files that other programs read. */
    formatDecimal: (amount: BigDecimal.BigDecimal) =>
      decimalFormat.format(toRoundedNumber(amount)),
    symbol:
      new Intl.NumberFormat(undefined, {
        style: "currency",
        currency,
        currencyDisplay: "narrowSymbol",
      })
        .formatToParts(0)
        .find((part) => part.type === "currency")?.value ?? currency,
  };
}
