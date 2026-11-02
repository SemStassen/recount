import { ClientId, ProjectId } from "@recount/kernel";
import { BigDecimal, Duration, Equal, Schema } from "effect";

import { roundToCurrency } from "./currency.ts";
import type { CurrencyCode } from "./currency.ts";

/** An amount of the Workspace currency for one hour of billable work. */
export const HourlyRateAmount = Schema.BigDecimal.check(
  Schema.isGreaterThanOrEqualToBigDecimal(BigDecimal.fromBigInt(0n)),
  // PostgreSQL stores amounts as numeric(12, 2).
  Schema.isLessThanBigDecimal(BigDecimal.fromBigInt(10_000_000_000n), {
    message: "Use an amount below 10,000,000,000",
  }),
  Schema.makeFilter(
    (amount: BigDecimal.BigDecimal) => BigDecimal.normalize(amount).scale <= 2,
    { message: "Use at most two decimals" }
  )
).pipe(Schema.brand("HourlyRateAmount"));

export type HourlyRateAmount = typeof HourlyRateAmount.Type;

export const HourlyRateAmountFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(HourlyRateAmount)
);

export const HourlyRateTarget = Schema.Union([
  Schema.TaggedStruct("Workspace", {}),
  Schema.TaggedStruct("Client", { clientId: ClientId }),
  Schema.TaggedStruct("Project", { projectId: ProjectId }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type HourlyRateTarget = typeof HourlyRateTarget.Type;

export const HourlyRate = Schema.Struct({
  target: HourlyRateTarget,
  amount: HourlyRateAmount,
});

export type HourlyRate = typeof HourlyRate.Type;

/** The rate set on this target itself, not one it inherits. */
export function ownHourlyRate(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget
): HourlyRateAmount | null {
  return (
    hourlyRates.find((hourlyRate) => Equal.equals(hourlyRate.target, target))
      ?.amount ?? null
  );
}

/** The most specific rate applies: Project, then Client, then Workspace. */
export function effectiveHourlyRate(
  hourlyRates: ReadonlyArray<HourlyRate>,
  {
    projectId,
    clientId,
  }: {
    readonly projectId: ProjectId | null;
    readonly clientId: ClientId | null;
  }
): HourlyRateAmount | null {
  if (projectId !== null) {
    const projectRate = ownHourlyRate(
      hourlyRates,
      HourlyRateTarget.cases.Project.make({ projectId })
    );

    if (projectRate !== null) {
      return projectRate;
    }
  }

  if (clientId !== null) {
    const clientRate = ownHourlyRate(
      hourlyRates,
      HourlyRateTarget.cases.Client.make({ clientId })
    );

    if (clientRate !== null) {
      return clientRate;
    }
  }

  return ownHourlyRate(hourlyRates, HourlyRateTarget.cases.Workspace.make({}));
}

/** What billable time charges, rounded per time entry so the lines of a bill add up to its total. */
export function billableAmount(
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
