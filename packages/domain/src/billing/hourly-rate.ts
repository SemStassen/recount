import { BigDecimal, Duration, Schema } from "effect";

const hourlyRateChecks = [
  Schema.isGreaterThanOrEqualToBigDecimal(BigDecimal.fromBigInt(0n)),
  // PostgreSQL stores rates as numeric(12, 2).
  Schema.isLessThanBigDecimal(BigDecimal.fromBigInt(10_000_000_000n)),
  Schema.makeFilter(
    (rate: BigDecimal.BigDecimal) => BigDecimal.normalize(rate).scale <= 2,
    { message: "Use at most two decimals" }
  ),
] as const;

/** An amount of the Workspace currency for one hour of billable work. */
export const HourlyRate = Schema.BigDecimal.check(...hourlyRateChecks).pipe(
  Schema.brand("HourlyRate")
);

export type HourlyRate = typeof HourlyRate.Type;

export const HourlyRateFromString = Schema.BigDecimalFromString.pipe(
  Schema.decodeTo(HourlyRate)
);

interface RateSource {
  readonly hourlyRate: HourlyRate | null;
}

/** The most specific rate applies: Project, then Client, then Workspace. */
export function effectiveHourlyRate({
  workspace,
  client,
  project,
}: {
  readonly workspace: RateSource;
  readonly client: RateSource | undefined;
  readonly project: RateSource | undefined;
}): HourlyRate | null {
  return project?.hourlyRate ?? client?.hourlyRate ?? workspace.hourlyRate;
}

const millisPerHour = BigDecimal.fromBigInt(3_600_000n);

export function billableAmount(
  duration: Duration.Duration,
  hourlyRate: HourlyRate
): BigDecimal.BigDecimal {
  return BigDecimal.divideUnsafe(
    BigDecimal.multiply(
      hourlyRate,
      BigDecimal.fromNumberUnsafe(Duration.toMillis(duration))
    ),
    millisPerHour
  );
}
