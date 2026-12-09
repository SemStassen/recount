import { CalendarDate, ClientId, ProjectId } from "@recount/kernel";
import { BigDecimal, Duration, Equal, Schema } from "effect";

import { roundToCurrency } from "./currency.ts";
import type { CurrencyCode } from "./currency.ts";
import { MoneyAmount } from "./money-amount.ts";

export const HourlyRateAmount = MoneyAmount.pipe(
  Schema.brand("HourlyRateAmount")
);

export type HourlyRateAmount = typeof HourlyRateAmount.Type;

export const HourlyRateAmountFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(HourlyRateAmount)
);

export const HourlyRateTarget = Schema.TaggedUnion({
  Workspace: {},
  Client: { clientId: ClientId },
  Project: { projectId: ProjectId },
});

export type HourlyRateTarget = typeof HourlyRateTarget.Type;

const BaseHourlyRate = Schema.Struct({
  target: HourlyRateTarget,
  effectiveFrom: Schema.Null,
  amount: HourlyRateAmount,
});

const DatedHourlyRate = Schema.Struct({
  target: HourlyRateTarget,
  effectiveFrom: CalendarDate,
  /** Null on a dated row stops this target's rate from that day, so the next target up applies. */
  amount: Schema.NullOr(HourlyRateAmount),
});

export const HourlyRate = Schema.Union([
  BaseHourlyRate,
  DatedHourlyRate,
]).annotate({ identifier: "HourlyRate" });

export type HourlyRate = typeof HourlyRate.Type;

function compareEffectiveFrom(
  left: CalendarDate | null,
  right: CalendarDate | null
): number {
  if (left === right) {
    return 0;
  }

  if (left === null) {
    return -1;
  }

  if (right === null) {
    return 1;
  }

  return left < right ? -1 : 1;
}

/** The rows of one target, oldest first. The row from the beginning comes first. */
export function hourlyRatesForTarget(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget
): ReadonlyArray<HourlyRate> {
  return hourlyRates
    .filter((hourlyRate) => Equal.equals(hourlyRate.target, target))
    .toSorted((left, right) =>
      compareEffectiveFrom(left.effectiveFrom, right.effectiveFrom)
    );
}

function ownHourlyRateFromSorted(
  entries: ReadonlyArray<HourlyRate>,
  day: CalendarDate
): HourlyRateAmount | null {
  const latest = entries.findLast(
    ({ effectiveFrom }) => effectiveFrom === null || effectiveFrom <= day
  );

  return latest?.amount ?? null;
}

/** The rate set on this target itself on that day, not one it inherits. */
export function ownHourlyRateAt(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget,
  day: CalendarDate
): HourlyRateAmount | null {
  return ownHourlyRateFromSorted(
    hourlyRatesForTarget(hourlyRates, target),
    day
  );
}

/** Pre-indexes a Project's candidate schedules once so many days resolve without rescanning all Workspace rates. */
export function makeHourlyRateResolver(
  hourlyRates: ReadonlyArray<HourlyRate>,
  {
    projectId,
    clientId,
  }: {
    readonly projectId: ProjectId | null;
    readonly clientId: ClientId | null;
  }
): (day: CalendarDate) => HourlyRateAmount | null {
  const schedules = [
    projectId === null
      ? null
      : hourlyRatesForTarget(
          hourlyRates,
          HourlyRateTarget.cases.Project.make({ projectId })
        ),
    clientId === null
      ? null
      : hourlyRatesForTarget(
          hourlyRates,
          HourlyRateTarget.cases.Client.make({ clientId })
        ),
    hourlyRatesForTarget(
      hourlyRates,
      HourlyRateTarget.cases.Workspace.make({})
    ),
  ].filter(
    (entries): entries is ReadonlyArray<HourlyRate> =>
      entries !== null && entries.length > 0
  );

  return (day) => {
    for (const entries of schedules) {
      const amount = ownHourlyRateFromSorted(entries, day);

      if (amount !== null) {
        return amount;
      }
    }

    return null;
  };
}

/** The most specific rate applies on that day: Project, then Client, then Workspace. */
export function effectiveHourlyRateAt(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: {
    readonly projectId: ProjectId | null;
    readonly clientId: ClientId | null;
  },
  day: CalendarDate
): HourlyRateAmount | null {
  return makeHourlyRateResolver(hourlyRates, target)(day);
}

/** The first change to this target after that day. */
export function nextHourlyRateChange(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget,
  afterDay: CalendarDate
): HourlyRate | null {
  return (
    hourlyRatesForTarget(hourlyRates, target).find(
      ({ effectiveFrom }) => effectiveFrom !== null && effectiveFrom > afterDay
    ) ?? null
  );
}

/** Whether this target has its own rate for any day on or after `fromDay`, or on any day when `fromDay` is null. */
export function hasHourlyRateOverrideFrom(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget,
  fromDay: CalendarDate | null
): boolean {
  const entries = hourlyRatesForTarget(hourlyRates, target);

  if (fromDay === null) {
    return entries.some(({ amount }) => amount !== null);
  }

  return (
    ownHourlyRateFromSorted(entries, fromDay) !== null ||
    entries.some(
      ({ effectiveFrom, amount }) =>
        effectiveFrom !== null && effectiveFrom > fromDay && amount !== null
    )
  );
}

/** What time is worth at an Hourly Rate, rounded per Time Entry so the lines of a bill add up to its total. */
export function amountAtHourlyRate(
  duration: Duration.Duration,
  hourlyRate: HourlyRateAmount,
  currency: CurrencyCode
): BigDecimal.BigDecimal {
  return roundToCurrency(
    BigDecimal.divideUnsafe(
      BigDecimal.multiply(
        hourlyRate,
        BigDecimal.fromNumberUnsafe(Duration.toMillis(duration))
      ),
      BigDecimal.fromBigInt(3_600_000n)
    ),
    currency
  );
}

export function durationAtHourlyRate(
  amount: BigDecimal.BigDecimal,
  hourlyRate: HourlyRateAmount
): Duration.Duration | null {
  if (BigDecimal.isZero(hourlyRate)) {
    return null;
  }

  return Duration.hours(
    BigDecimal.toNumberUnsafe(amount) / BigDecimal.toNumberUnsafe(hourlyRate)
  );
}
